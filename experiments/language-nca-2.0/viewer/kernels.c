// Float32 matrix and attention kernels. Compile with wasm SIMD, no system libraries.
typedef float V __attribute__((vector_size(16),aligned(4)));
__attribute__((import_module("env"),import_name("expf"))) extern float external_exp(float);
void mat(float *x,float *w,float *z,int n,int d,int out){
  for(int i=0;i<n;i++) for(int j=0;j<out;j++){
    const V *a=(V*)(x+i*d),*b=(V*)(w+j*d);
    V s={0,0,0,0};
    for(int k=0;k<d/4;k++)s+=a[k]*b[k];
    z[i*out+j]=s[0]+s[1]+s[2]+s[3];
  }
}
void norm(float *x,float *w,float *z,int n,int d){
  for(int i=0;i<n;i++){
    float s=0;
    for(int j=0;j<d;j++)s+=x[j]*x[j];
    float scale=1.f/__builtin_sqrtf(s/d+1.e-5f);
    for(int j=0;j<d;j++)z[j]=x[j]*w[j]*scale;
    x+=d;z+=d;
  }
}
void add(float*x,float*y,int n){for(int i=0;i<n;i++)x[i]+=y[i];}
void relu(float*x,int n){for(int i=0;i<n;i++)if(x[i]<0)x[i]=0;}
void attend(float*q,float*k,float*v,float*o,int n,int m,int d,int causal){
  int r=d/4;float dots[512];
  for(int i=0;i<n;i++)for(int h=0;h<d;h+=r){
    int stop=causal?i+1:m;
    float mx=-1.e30f;
    for(int j=0;j<stop;j++){
      float s=0;
      for(int a=0;a<r;a++)s+=q[i*d+h+a]*k[j*d+h+a];
      dots[j]=s/__builtin_sqrtf(r);
      if(dots[j]>mx)mx=dots[j];
    }
    float t=0;
    for(int j=0;j<stop;j++){dots[j]=external_exp(dots[j]-mx);t+=dots[j];}
    for(int a=0;a<r;a++){
      float s=0;
      for(int j=0;j<stop;j++)s+=dots[j]*v[j*d+h+a];
      o[i*d+h+a]=s/t;
    }
  }
}
