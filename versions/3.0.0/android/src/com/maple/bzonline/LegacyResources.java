package com.maple.bzonline;

import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.nio.file.attribute.BasicFileAttributes;
import java.util.function.Consumer;

/** Only the old APK extractor owned files/resources-<12 hex digits>. */
final class LegacyResources {
    private LegacyResources() {}

    private static boolean recognized(Path dir) throws IOException {
        if (!Files.isDirectory(dir, LinkOption.NOFOLLOW_LINKS)) return false;
        try (DirectoryStream<Path> stream = Files.newDirectoryStream(dir)) {
            for (Path file : stream) {
                String name = file.getFileName().toString();
                if (Files.isSymbolicLink(file)) return false;
                if ("ori".equals(name) || "client".equals(name)) {
                    if (!Files.isDirectory(file, LinkOption.NOFOLLOW_LINKS)) return false;
                } else if (".complete".equals(name)) {
                    if (!Files.isRegularFile(file, LinkOption.NOFOLLOW_LINKS) || Files.size(file) != 64) return false;
                    String hash = new String(Files.readAllBytes(file), StandardCharsets.US_ASCII);
                    if (!hash.matches("[a-f0-9]{64}") || !dir.getFileName().toString().equals("resources-" + hash.substring(0,12))) return false;
                } else if (!"resource-aliases.json".equals(name) || !Files.isRegularFile(file, LinkOption.NOFOLLOW_LINKS)) {
                    return false;
                }
            }
        }
        // Interrupted extraction or cleanup can leave a directory without a stamp.
        return true;
    }

    static synchronized void clean(File files, Consumer<Exception> report) {
        File[] candidates = files.listFiles((parent, name) -> name.matches("resources-[a-f0-9]{12}"));
        if (candidates == null) return;
        for (File candidate : candidates) {
            try {
                Path dir = candidate.toPath();
                if (!recognized(dir)) continue;
                // walkFileTree never follows links by default. Unlink a nested
                // link itself, never its target. A failure is retried next start.
                Files.walkFileTree(dir, new SimpleFileVisitor<Path>() {
                    @Override public FileVisitResult visitFile(Path file, BasicFileAttributes attrs) throws IOException {
                        Files.delete(file);
                        return FileVisitResult.CONTINUE;
                    }
                    @Override public FileVisitResult postVisitDirectory(Path folder, IOException error) throws IOException {
                        if (error != null) throw error;
                        Files.delete(folder);
                        return FileVisitResult.CONTINUE;
                    }
                });
            } catch (IOException | SecurityException | DirectoryIteratorException error) {
                report.accept(error);
            }
        }
    }
}
