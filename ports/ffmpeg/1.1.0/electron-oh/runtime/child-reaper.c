// SPDX-License-Identifier: MIT
// Resolve Node N-API and libuv only from the exact Electron ELF. HarmonyOS also
// exports these names for ArkTS; global symbol interposition is not safe here.
#include <node_api.h>
#include <dlfcn.h>
#include <pthread.h>
#include <unistd.h>
#include <string.h>
static void* engine;
static pthread_once_t once=PTHREAD_ONCE_INIT;
static napi_status (*get_loop)(napi_env,struct uv_loop_s**);
static napi_status (*get_undefined)(napi_env,napi_value*);
static napi_status (*create_function)(napi_env,const char*,size_t,napi_callback,void*,napi_value*);
static napi_status (*set_property)(napi_env,napi_value,const char*,napi_value);
static napi_status (*throw_error)(napi_env,const char*,const char*);
static void (*wait_children)(struct uv_loop_s*);
static void resolve_api(void) {
 engine=dlopen("/data/storage/el1/bundle/libs/arm64/libelectron.so",RTLD_LAZY|RTLD_NOLOAD);
 if(!engine) engine=dlopen("libelectron.so",RTLD_LAZY|RTLD_NOLOAD);
 if(!engine)return;
 get_loop=dlsym(engine,"napi_get_uv_event_loop");
 get_undefined=dlsym(engine,"napi_get_undefined");
 create_function=dlsym(engine,"napi_create_function");
 set_property=dlsym(engine,"napi_set_named_property");
 throw_error=dlsym(engine,"napi_throw_error");
 wait_children=dlsym(engine,"uv__wait_children");
}
static napi_value poll_children(napi_env env,napi_callback_info info) {
 struct uv_loop_s* loop=0;
 if(get_loop(env,&loop)!=napi_ok||!loop){throw_error(env,0,"Node environment has no libuv loop");return 0;}
 wait_children(loop);
 napi_value out;get_undefined(env,&out);return out;
}
static napi_value init(napi_env env,napi_value exports) {
 pthread_once(&once,resolve_api);
 if(!get_loop||!get_undefined||!create_function||!set_property||!throw_error||!wait_children){
  const char* error="Electron child reaper: exact engine API lookup failed\n";write(2,error,strlen(error));return 0;
 }
 napi_value fn;
 if(create_function(env,"poll",NAPI_AUTO_LENGTH,poll_children,0,&fn)!=napi_ok||set_property(env,exports,"poll",fn)!=napi_ok){throw_error(env,0,"Cannot expose child reaper");return 0;}
 return exports;
}
NAPI_MODULE(NODE_GYP_MODULE_NAME,init)
