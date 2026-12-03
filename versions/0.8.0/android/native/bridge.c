#include <jni.h>
extern int node_start(int argc,char **argv) __asm__("_ZN4node5StartEiPPc");
extern int setenv(const char*,const char*,int);
extern int chdir(const char*);
extern unsigned long strlen(const char*);
extern char *strcpy(char*,const char*);
extern char *strcat(char*,const char*);
extern void *malloc(unsigned long);
extern int open(const char*,int,...);
extern int dup2(int,int);
JNIEXPORT jint JNICALL Java_com_maple_bzoffline_MainActivity_startNode(JNIEnv *env,jclass cls,jstring rootValue,jstring saveValue){
 const char *root=(*env)->GetStringUTFChars(env,rootValue,0),*save=(*env)->GetStringUTFChars(env,saveValue,0);
 setenv("BZ_PUBLIC","0",1);setenv("PORT","18766",1);setenv("BZ_FETCH_ASSETS","0",1);setenv("BZ_OFFLINE_PACKAGE","1",1);setenv("BZ_DATA_DIR",save,1);chdir(root);
 char *log=malloc(strlen(save)+32);strcpy(log,save);strcat(log,"/server.log");int fd=open(log,0x441,0600);if(fd>=0){dup2(fd,1);dup2(fd,2);}
 char *name=malloc(5),*entry=malloc(strlen(root)+32);strcpy(name,"node");strcpy(entry,root);strcat(entry,"/android-entry.cjs");char *argv[]={name,entry,0};
 (*env)->ReleaseStringUTFChars(env,rootValue,root);(*env)->ReleaseStringUTFChars(env,saveValue,save);
 return node_start(2,argv);
}
