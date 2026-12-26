package com.maple.bzonline;

import android.content.res.AssetFileDescriptor;
import android.content.res.AssetManager;
import android.util.JsonReader;
import android.util.JsonToken;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.util.*;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/** Read the stored game.zip in place. Each WebView request owns its own descriptor. */
final class GameArchive {
    private final AssetManager assets;
    // Each logical name points directly at its physical entry. Aliases share
    // the canonical file name and offset, including for native fallbacks.
    private static final class Location {
        final String name;
        final long offset;
        Location(String name,long offset){this.name=name;this.offset=offset;}
    }
    private final Map<String,Location> offsets;
    private final long length;

    GameArchive(AssetManager assets, int count, int aliasCount, long length) throws IOException {
        this.assets = assets;
        this.length = length;
        try (AssetFileDescriptor archive = assets.openFd("game.zip");
             DataInputStream in = new DataInputStream(new BufferedInputStream(assets.open("game.idx"), 65536))) {
            if (archive.getLength() != length || in.readInt() != 0x425a3031 ||
                in.readLong() != length || in.readInt() != count || count < 1 || count > 500000 || aliasCount < 0 || aliasCount > 500000)
                throw new IOException("游戏资源索引与安装包不匹配");
            offsets = new HashMap<>((count + aliasCount) * 4 / 3 + 1);
            byte[] bytes = new byte[256];
            long previous = -1;
            for (int i = 0; i < count; i++) {
                long offset = in.readLong();
                int size=in.readUnsignedShort();
                if(size>bytes.length)bytes=new byte[size];
                in.readFully(bytes,0,size);
                String name=new String(bytes,0,size,StandardCharsets.UTF_8);
                if (offset <= previous || offset > length - 30 || offsets.put(name, new Location(name,offset)) != null)
                    throw new IOException("游戏资源索引无效");
                previous = offset;
            }
            if (in.read() != -1) throw new IOException("游戏资源索引长度错误");
        }
        // Stream the signed APK's alias table. Do not materialize the whole
        // JSON string, a JSONObject tree or a second lookup map on startup.
        try (JsonReader reader=new JsonReader(new InputStreamReader(open("resource-aliases.json"),StandardCharsets.UTF_8))) {
            reader.beginObject();
            while(reader.hasNext()){
                String alias=reader.nextName(),target=reader.nextString();
                Location location=offsets.get(target);
                if(!alias.startsWith("ori/") || !target.startsWith("ori/") ||
                   location==null || !target.equals(location.name) || offsets.put(alias,location)!=null)
                    throw new IOException("游戏资源别名无效");
            }
            reader.endObject();
            if(reader.peek()!=JsonToken.END_DOCUMENT || offsets.size()!=count+aliasCount)
                throw new IOException("游戏资源别名数量错误");
        } catch (IllegalStateException error) {
            throw new IOException("游戏资源别名格式错误",error);
        }
    }

    Set<String> names() { return Collections.unmodifiableSet(offsets.keySet()); }
    String resolve(String path) {
        Location found=offsets.get(path);
        return found==null?null:found.name;
    }

    InputStream open(String path) throws IOException {
        Location location=offsets.get(path);
        if(location==null)throw new FileNotFoundException(path);
        long offset=location.offset;
        AssetFileDescriptor fd = assets.openFd("game.zip");
        // A slice of a STORED asset seeks directly to the local header. Do not
        // skip through or inflate earlier entries. Closing the stream owns fd.
        Closeable owner = fd;
        try {
            AssetFileDescriptor slice = new AssetFileDescriptor(fd.getParcelFileDescriptor(),
                    fd.getStartOffset() + offset, length - offset);
            ZipInputStream zip = new ZipInputStream(new BufferedInputStream(slice.createInputStream(), 16384));
            owner = zip;
            ZipEntry entry = zip.getNextEntry();
            if (entry == null || !location.name.equals(entry.getName()) || entry.isDirectory())
                throw new IOException("游戏资源索引错位 " + path);
            return zip;
        } catch (IOException | RuntimeException failure) {
            owner.close();
            throw failure;
        }
    }

    // The updater verifies ordinary Files. Only its signed client allowlist
    // needs to exist on disk. Use one stable directory across APK upgrades.
    void prepareClient(File root, UpdateManifest base) throws Exception {
        byte[] buffer = new byte[65536];
        for (UpdateManifest.Entry entry : base.files.values()) {
            File file = new File(root, entry.path);
            if (file.isFile() && file.length() == entry.bytes &&
                    UpdateManifest.hashFile(file).equals(entry.sha)) continue;
            Files.createDirectories(file.getParentFile().toPath());
            File part = new File(file.getParentFile(), file.getName() + ".tmp");
            try {
                try (InputStream input = open(entry.path); OutputStream out = new FileOutputStream(part)) {
                    long total = 0;
                    int n;
                    while ((n = input.read(buffer)) != -1) {
                        if ((total += n) > entry.bytes) throw new IOException("客户端文件长度超限");
                        out.write(buffer, 0, n);
                    }
                }
                if (part.length() != entry.bytes || !UpdateManifest.hashFile(part).equals(entry.sha))
                    throw new IOException("客户端文件校验失败 " + entry.path);
                Files.move(part.toPath(), file.toPath(), StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
            } finally {
                Files.deleteIfExists(part.toPath());
            }
        }
    }
}
