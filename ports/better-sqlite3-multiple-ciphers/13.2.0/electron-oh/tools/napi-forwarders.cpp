// MIT; generated from Node C API declarations. No vendor shim binary.
#include <node_api.h>
#include <dlfcn.h>
#include <cstdio>
#include <cstdlib>
static void* resolve(const char* name) { static void* handle=dlopen("libelectron.so", RTLD_NOW|RTLD_LOCAL); void* fn=handle?dlsym(handle,name):nullptr; if(!fn){fprintf(stderr,"bs3mc missing Electron symbol: %s\n",name);abort();} return fn; }
extern "C" napi_status napi_add_env_cleanup_hook(
    node_api_basic_env env, napi_cleanup_hook fun, void* arg) { static auto fn=reinterpret_cast<decltype(&napi_add_env_cleanup_hook)>(resolve("napi_add_env_cleanup_hook")); return fn(env,fun,arg); }
extern "C" napi_status napi_add_finalizer(napi_env env,
                   napi_value js_object,
                   void* finalize_data,
                   node_api_basic_finalize finalize_cb,
                   void* finalize_hint,
                   napi_ref* result) { static auto fn=reinterpret_cast<decltype(&napi_add_finalizer)>(resolve("napi_add_finalizer")); return fn(env,js_object,finalize_data,finalize_cb,finalize_hint,result); }
extern "C" napi_status napi_call_function(napi_env env,
                                                      napi_value recv,
                                                      napi_value func,
                                                      size_t argc,
                                                      const napi_value* argv,
                                                      napi_value* result) { static auto fn=reinterpret_cast<decltype(&napi_call_function)>(resolve("napi_call_function")); return fn(env,recv,func,argc,argv,result); }
extern "C" napi_status napi_check_object_type_tag(napi_env env,
                           napi_value value,
                           const napi_type_tag* type_tag,
                           bool* result) { static auto fn=reinterpret_cast<decltype(&napi_check_object_type_tag)>(resolve("napi_check_object_type_tag")); return fn(env,value,type_tag,result); }
extern "C" napi_status napi_close_escapable_handle_scope(
    napi_env env, napi_escapable_handle_scope scope) { static auto fn=reinterpret_cast<decltype(&napi_close_escapable_handle_scope)>(resolve("napi_close_escapable_handle_scope")); return fn(env,scope); }
extern "C" napi_status napi_close_handle_scope(napi_env env, napi_handle_scope scope) { static auto fn=reinterpret_cast<decltype(&napi_close_handle_scope)>(resolve("napi_close_handle_scope")); return fn(env,scope); }
extern "C" napi_status napi_create_array_with_length(napi_env env, size_t length, napi_value* result) { static auto fn=reinterpret_cast<decltype(&napi_create_array_with_length)>(resolve("napi_create_array_with_length")); return fn(env,length,result); }
extern "C" napi_status napi_create_bigint_int64(napi_env env,
                                                            int64_t value,
                                                            napi_value* result) { static auto fn=reinterpret_cast<decltype(&napi_create_bigint_int64)>(resolve("napi_create_bigint_int64")); return fn(env,value,result); }
extern "C" napi_status napi_create_buffer_copy(napi_env env,
                                                           size_t length,
                                                           const void* data,
                                                           void** result_data,
                                                           napi_value* result) { static auto fn=reinterpret_cast<decltype(&napi_create_buffer_copy)>(resolve("napi_create_buffer_copy")); return fn(env,length,data,result_data,result); }
extern "C" napi_status napi_create_double(napi_env env,
                                                      double value,
                                                      napi_value* result) { static auto fn=reinterpret_cast<decltype(&napi_create_double)>(resolve("napi_create_double")); return fn(env,value,result); }
extern "C" napi_status napi_create_error(napi_env env,
                                                     napi_value code,
                                                     napi_value msg,
                                                     napi_value* result) { static auto fn=reinterpret_cast<decltype(&napi_create_error)>(resolve("napi_create_error")); return fn(env,code,msg,result); }
extern "C" napi_status napi_create_external_buffer(napi_env env,
                            size_t length,
                            void* data,
                            node_api_basic_finalize finalize_cb,
                            void* finalize_hint,
                            napi_value* result) { static auto fn=reinterpret_cast<decltype(&napi_create_external_buffer)>(resolve("napi_create_external_buffer")); return fn(env,length,data,finalize_cb,finalize_hint,result); }
extern "C" napi_status napi_create_function(napi_env env,
                                                        const char* utf8name,
                                                        size_t length,
                                                        napi_callback cb,
                                                        void* data,
                                                        napi_value* result) { static auto fn=reinterpret_cast<decltype(&napi_create_function)>(resolve("napi_create_function")); return fn(env,utf8name,length,cb,data,result); }
extern "C" napi_status napi_create_object(napi_env env,
                                                      napi_value* result) { static auto fn=reinterpret_cast<decltype(&napi_create_object)>(resolve("napi_create_object")); return fn(env,result); }
extern "C" napi_status napi_create_range_error(napi_env env,
                                                           napi_value code,
                                                           napi_value msg,
                                                           napi_value* result) { static auto fn=reinterpret_cast<decltype(&napi_create_range_error)>(resolve("napi_create_range_error")); return fn(env,code,msg,result); }
extern "C" napi_status napi_create_reference(napi_env env,
                      napi_value value,
                      uint32_t initial_refcount,
                      napi_ref* result) { static auto fn=reinterpret_cast<decltype(&napi_create_reference)>(resolve("napi_create_reference")); return fn(env,value,initial_refcount,result); }
extern "C" napi_status napi_create_string_utf8(napi_env env,
                                                           const char* str,
                                                           size_t length,
                                                           napi_value* result) { static auto fn=reinterpret_cast<decltype(&napi_create_string_utf8)>(resolve("napi_create_string_utf8")); return fn(env,str,length,result); }
extern "C" napi_status napi_create_type_error(napi_env env,
                                                          napi_value code,
                                                          napi_value msg,
                                                          napi_value* result) { static auto fn=reinterpret_cast<decltype(&napi_create_type_error)>(resolve("napi_create_type_error")); return fn(env,code,msg,result); }
extern "C" napi_status napi_define_class(napi_env env,
                  const char* utf8name,
                  size_t length,
                  napi_callback constructor,
                  void* data,
                  size_t property_count,
                  const napi_property_descriptor* properties,
                  napi_value* result) { static auto fn=reinterpret_cast<decltype(&napi_define_class)>(resolve("napi_define_class")); return fn(env,utf8name,length,constructor,data,property_count,properties,result); }
extern "C" napi_status napi_define_properties(napi_env env,
                       napi_value object,
                       size_t property_count,
                       const napi_property_descriptor* properties) { static auto fn=reinterpret_cast<decltype(&napi_define_properties)>(resolve("napi_define_properties")); return fn(env,object,property_count,properties); }
extern "C" napi_status napi_delete_reference(node_api_basic_env env,
                                                         napi_ref ref) { static auto fn=reinterpret_cast<decltype(&napi_delete_reference)>(resolve("napi_delete_reference")); return fn(env,ref); }
extern "C" napi_status napi_escape_handle(napi_env env,
                   napi_escapable_handle_scope scope,
                   napi_value escapee,
                   napi_value* result) { static auto fn=reinterpret_cast<decltype(&napi_escape_handle)>(resolve("napi_escape_handle")); return fn(env,scope,escapee,result); }
extern "C" void napi_fatal_error(const char* location,
                 size_t location_len,
                 const char* message,
                 size_t message_len) { static auto fn=reinterpret_cast<decltype(&napi_fatal_error)>(resolve("napi_fatal_error")); fn(location,location_len,message,message_len); __builtin_unreachable(); }
extern "C" napi_status napi_get_and_clear_last_exception(napi_env env, napi_value* result) { static auto fn=reinterpret_cast<decltype(&napi_get_and_clear_last_exception)>(resolve("napi_get_and_clear_last_exception")); return fn(env,result); }
extern "C" napi_status napi_get_array_length(napi_env env,
                                                         napi_value value,
                                                         uint32_t* result) { static auto fn=reinterpret_cast<decltype(&napi_get_array_length)>(resolve("napi_get_array_length")); return fn(env,value,result); }
extern "C" napi_status napi_get_boolean(napi_env env,
                                                    bool value,
                                                    napi_value* result) { static auto fn=reinterpret_cast<decltype(&napi_get_boolean)>(resolve("napi_get_boolean")); return fn(env,value,result); }
extern "C" napi_status napi_get_cb_info(
    napi_env env,               
    napi_callback_info cbinfo,  
    size_t* argc,      
                       
    napi_value* argv,  
    napi_value* this_arg,  
    void** data) { static auto fn=reinterpret_cast<decltype(&napi_get_cb_info)>(resolve("napi_get_cb_info")); return fn(env,cbinfo,argc,argv,this_arg,data); }
extern "C" napi_status napi_get_element(napi_env env,
                                                    napi_value object,
                                                    uint32_t index,
                                                    napi_value* result) { static auto fn=reinterpret_cast<decltype(&napi_get_element)>(resolve("napi_get_element")); return fn(env,object,index,result); }
extern "C" napi_status napi_get_global(napi_env env,
                                                   napi_value* result) { static auto fn=reinterpret_cast<decltype(&napi_get_global)>(resolve("napi_get_global")); return fn(env,result); }
extern "C" napi_status napi_get_last_error_info(
    node_api_basic_env env, const napi_extended_error_info** result) { static auto fn=reinterpret_cast<decltype(&napi_get_last_error_info)>(resolve("napi_get_last_error_info")); return fn(env,result); }
extern "C" napi_status napi_get_named_property(napi_env env,
                                                           napi_value object,
                                                           const char* utf8name,
                                                           napi_value* result) { static auto fn=reinterpret_cast<decltype(&napi_get_named_property)>(resolve("napi_get_named_property")); return fn(env,object,utf8name,result); }
extern "C" napi_status napi_get_new_target(
    napi_env env, napi_callback_info cbinfo, napi_value* result) { static auto fn=reinterpret_cast<decltype(&napi_get_new_target)>(resolve("napi_get_new_target")); return fn(env,cbinfo,result); }
extern "C" napi_status napi_get_null(napi_env env,
                                                 napi_value* result) { static auto fn=reinterpret_cast<decltype(&napi_get_null)>(resolve("napi_get_null")); return fn(env,result); }
extern "C" napi_status napi_get_property(napi_env env,
                                                     napi_value object,
                                                     napi_value key,
                                                     napi_value* result) { static auto fn=reinterpret_cast<decltype(&napi_get_property)>(resolve("napi_get_property")); return fn(env,object,key,result); }
extern "C" napi_status napi_get_prototype(napi_env env,
                                                      napi_value object,
                                                      napi_value* result) { static auto fn=reinterpret_cast<decltype(&napi_get_prototype)>(resolve("napi_get_prototype")); return fn(env,object,result); }
extern "C" napi_status napi_get_reference_value(napi_env env,
                                                            napi_ref ref,
                                                            napi_value* result) { static auto fn=reinterpret_cast<decltype(&napi_get_reference_value)>(resolve("napi_get_reference_value")); return fn(env,ref,result); }
extern "C" napi_status napi_get_typedarray_info(napi_env env,
                         napi_value typedarray,
                         napi_typedarray_type* type,
                         size_t* length,
                         void** data,
                         napi_value* arraybuffer,
                         size_t* byte_offset) { static auto fn=reinterpret_cast<decltype(&napi_get_typedarray_info)>(resolve("napi_get_typedarray_info")); return fn(env,typedarray,type,length,data,arraybuffer,byte_offset); }
extern "C" napi_status napi_get_undefined(napi_env env,
                                                      napi_value* result) { static auto fn=reinterpret_cast<decltype(&napi_get_undefined)>(resolve("napi_get_undefined")); return fn(env,result); }
extern "C" napi_status napi_get_value_bigint_int64(napi_env env,
                                                               napi_value value,
                                                               int64_t* result,
                                                               bool* lossless) { static auto fn=reinterpret_cast<decltype(&napi_get_value_bigint_int64)>(resolve("napi_get_value_bigint_int64")); return fn(env,value,result,lossless); }
extern "C" napi_status napi_get_value_bool(napi_env env,
                                                       napi_value value,
                                                       bool* result) { static auto fn=reinterpret_cast<decltype(&napi_get_value_bool)>(resolve("napi_get_value_bool")); return fn(env,value,result); }
extern "C" napi_status napi_get_value_double(napi_env env,
                                                         napi_value value,
                                                         double* result) { static auto fn=reinterpret_cast<decltype(&napi_get_value_double)>(resolve("napi_get_value_double")); return fn(env,value,result); }
extern "C" napi_status napi_get_value_int32(napi_env env,
                                                        napi_value value,
                                                        int32_t* result) { static auto fn=reinterpret_cast<decltype(&napi_get_value_int32)>(resolve("napi_get_value_int32")); return fn(env,value,result); }
extern "C" napi_status napi_get_value_string_utf8(
    napi_env env, napi_value value, char* buf, size_t bufsize, size_t* result) { static auto fn=reinterpret_cast<decltype(&napi_get_value_string_utf8)>(resolve("napi_get_value_string_utf8")); return fn(env,value,buf,bufsize,result); }
extern "C" napi_status napi_has_own_property(napi_env env,
                                                         napi_value object,
                                                         napi_value key,
                                                         bool* result) { static auto fn=reinterpret_cast<decltype(&napi_has_own_property)>(resolve("napi_has_own_property")); return fn(env,object,key,result); }
extern "C" napi_status napi_has_property(napi_env env,
                                                     napi_value object,
                                                     napi_value key,
                                                     bool* result) { static auto fn=reinterpret_cast<decltype(&napi_has_property)>(resolve("napi_has_property")); return fn(env,object,key,result); }
extern "C" napi_status napi_is_array(napi_env env,
                                                 napi_value value,
                                                 bool* result) { static auto fn=reinterpret_cast<decltype(&napi_is_array)>(resolve("napi_is_array")); return fn(env,value,result); }
extern "C" napi_status napi_is_buffer(napi_env env,
                                                  napi_value value,
                                                  bool* result) { static auto fn=reinterpret_cast<decltype(&napi_is_buffer)>(resolve("napi_is_buffer")); return fn(env,value,result); }
extern "C" napi_status napi_is_exception_pending(napi_env env,
                                                             bool* result) { static auto fn=reinterpret_cast<decltype(&napi_is_exception_pending)>(resolve("napi_is_exception_pending")); return fn(env,result); }
extern "C" napi_status napi_new_instance(napi_env env,
                                                     napi_value constructor,
                                                     size_t argc,
                                                     const napi_value* argv,
                                                     napi_value* result) { static auto fn=reinterpret_cast<decltype(&napi_new_instance)>(resolve("napi_new_instance")); return fn(env,constructor,argc,argv,result); }
extern "C" napi_status napi_open_escapable_handle_scope(
    napi_env env, napi_escapable_handle_scope* result) { static auto fn=reinterpret_cast<decltype(&napi_open_escapable_handle_scope)>(resolve("napi_open_escapable_handle_scope")); return fn(env,result); }
extern "C" napi_status napi_open_handle_scope(napi_env env, napi_handle_scope* result) { static auto fn=reinterpret_cast<decltype(&napi_open_handle_scope)>(resolve("napi_open_handle_scope")); return fn(env,result); }
extern "C" napi_status napi_remove_wrap(napi_env env,
                                                    napi_value js_object,
                                                    void** result) { static auto fn=reinterpret_cast<decltype(&napi_remove_wrap)>(resolve("napi_remove_wrap")); return fn(env,js_object,result); }
extern "C" napi_status napi_set_element(napi_env env,
                                                    napi_value object,
                                                    uint32_t index,
                                                    napi_value value) { static auto fn=reinterpret_cast<decltype(&napi_set_element)>(resolve("napi_set_element")); return fn(env,object,index,value); }
extern "C" napi_status napi_set_named_property(napi_env env,
                                                           napi_value object,
                                                           const char* utf8name,
                                                           napi_value value) { static auto fn=reinterpret_cast<decltype(&napi_set_named_property)>(resolve("napi_set_named_property")); return fn(env,object,utf8name,value); }
extern "C" napi_status napi_set_property(napi_env env,
                                                     napi_value object,
                                                     napi_value key,
                                                     napi_value value) { static auto fn=reinterpret_cast<decltype(&napi_set_property)>(resolve("napi_set_property")); return fn(env,object,key,value); }
extern "C" napi_status napi_throw(napi_env env, napi_value error) { static auto fn=reinterpret_cast<decltype(&napi_throw)>(resolve("napi_throw")); return fn(env,error); }
extern "C" napi_status napi_type_tag_object(
    napi_env env, napi_value value, const napi_type_tag* type_tag) { static auto fn=reinterpret_cast<decltype(&napi_type_tag_object)>(resolve("napi_type_tag_object")); return fn(env,value,type_tag); }
extern "C" napi_status napi_typeof(napi_env env,
                                               napi_value value,
                                               napi_valuetype* result) { static auto fn=reinterpret_cast<decltype(&napi_typeof)>(resolve("napi_typeof")); return fn(env,value,result); }
extern "C" napi_status napi_unwrap(napi_env env,
                                               napi_value js_object,
                                               void** result) { static auto fn=reinterpret_cast<decltype(&napi_unwrap)>(resolve("napi_unwrap")); return fn(env,js_object,result); }
extern "C" napi_status napi_wrap(napi_env env,
          napi_value js_object,
          void* native_object,
          node_api_basic_finalize finalize_cb,
          void* finalize_hint,
          napi_ref* result) { static auto fn=reinterpret_cast<decltype(&napi_wrap)>(resolve("napi_wrap")); return fn(env,js_object,native_object,finalize_cb,finalize_hint,result); }
