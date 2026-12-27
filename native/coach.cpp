#include "llama.h"
#include <memory>
#include <string>
#include <vector>
#include <iostream>
#include <mutex>
#include <stdexcept>
#include <atomic>
#include <chrono>
static std::once_flag init;
static std::atomic_bool stopped{false};

static std::string generate(const char *path, std::string facts) {
    std::call_once(init, []{llama_backend_init();});
    const std::string input =
        "<|im_start|>system\nYou are a concise chess tutor. Give one practical training tip in plain English based ONLY on the supplied facts. "
        "Use one or two short sentences. Do not name moves, squares, or variations. Do not mention yourself. No markdown.<|im_end|>\n"
        "<|im_start|>user\n"+facts+" /no_think<|im_end|>\n<|im_start|>assistant\n<think>\n\n</think>\n\n";
    auto mp=llama_model_default_params();
    mp.n_gpu_layers=0;mp.use_mmap=true;
    std::unique_ptr<llama_model,decltype(&llama_model_free)> model(llama_model_load_from_file(path,mp),llama_model_free);
    if(!model)return {};
    auto vocab=llama_model_get_vocab(model.get());
    std::vector<llama_token> tokens(384);
    int n=llama_tokenize(vocab,input.c_str(),input.size(),tokens.data(),tokens.size(),false,true);
    if(n<=0)return {};
    auto cp=llama_context_default_params();
    cp.n_ctx=512;cp.n_batch=384;cp.n_ubatch=128;cp.n_threads=3;cp.n_threads_batch=3;
    cp.abort_callback=[](void*){return stopped.load();};
    std::unique_ptr<llama_context,decltype(&llama_free)> ctx(llama_init_from_model(model.get(),cp),llama_free);
    if(!ctx)return {};
    std::unique_ptr<llama_sampler,decltype(&llama_sampler_free)> sampler(llama_sampler_init_greedy(),llama_sampler_free);
    auto batch=llama_batch_get_one(tokens.data(),n);
    std::string out;
    llama_token token;
    auto limit=std::chrono::steady_clock::now()+std::chrono::seconds(50);
    for(int i=0;i<82;i++){
        if(stopped||std::chrono::steady_clock::now()>limit||llama_decode(ctx.get(),batch)!=0)return {};
        token=llama_sampler_sample(sampler.get(),ctx.get(),-1);
        if(llama_vocab_is_eog(vocab,token))break;
        char buf[256];int len=llama_token_to_piece(vocab,token,buf,sizeof(buf),0,false);
        if(len<0)return {};
        out.append(buf,len);
        batch=llama_batch_get_one(&token,1);
    }
    return out;
}
#ifdef __ANDROID__
#include <jni.h>
extern "C" JNIEXPORT void JNICALL Java_com_chessvision_mobile_LocalCoach_interruptNative(JNIEnv*,jclass){stopped=true;}
extern "C" JNIEXPORT jbyteArray JNICALL Java_com_chessvision_mobile_LocalCoach_generateNative(JNIEnv* env,jclass,jstring file,jstring input){
    stopped=false;
    const char *path=env->GetStringUTFChars(file,nullptr),*text=env->GetStringUTFChars(input,nullptr);
    if(!path||!text)return nullptr;
    std::string out;
    try{out=generate(path,text);}catch(...){}
    env->ReleaseStringUTFChars(file,path);env->ReleaseStringUTFChars(input,text);
    auto result=env->NewByteArray(out.size());
    if(result)env->SetByteArrayRegion(result,0,out.size(),reinterpret_cast<const jbyte*>(out.data()));
    return result;
}
#else
int main(int argc,char**argv){
 if(argc!=3)return 2;
 auto out=generate(argv[1],argv[2]);std::cout<<out<<std::endl;return out.empty();
}
#endif
