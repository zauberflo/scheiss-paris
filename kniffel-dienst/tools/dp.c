// Exact solo DP (no extra-Kniffel bonus). Output float32 V[mask][u], mask = open categories
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
static int R[252][6],nR,K[462][6],nK,idx[6][6][6][6][6][6],kidx[6][6][6][6][6][6];
static double PR[462][252],P0[252];static float V[8192][64];static int S[252][13];
static int tr[462][252],trn[462];static float trp[462][252];static int sub[252][32],subn[252];
static double f(int n){double r=1;while(n>1)r*=n--;return r;}
int main(){
 for(int t=0;t<=5;t++){int c[6];
  for(c[0]=0;c[0]<=t;c[0]++)for(c[1]=0;c[0]+c[1]<=t;c[1]++)for(c[2]=0;c[0]+c[1]+c[2]<=t;c[2]++)for(c[3]=0;c[0]+c[1]+c[2]+c[3]<=t;c[3]++)for(c[4]=0;c[0]+c[1]+c[2]+c[3]+c[4]<=t;c[4]++){
   c[5]=t-c[0]-c[1]-c[2]-c[3]-c[4];memcpy(K[nK],c,24);kidx[c[0]][c[1]][c[2]][c[3]][c[4]][c[5]]=nK++;
   if(t==5){memcpy(R[nR],c,24);idx[c[0]][c[1]][c[2]][c[3]][c[4]][c[5]]=nR++;}}}
 for(int k=0;k<nK;k++){int t=0;for(int i=0;i<6;i++)t+=K[k][i];
  for(int r=0;r<nR;r++){double p=f(5-t);int ok=1;for(int i=0;i<6;i++){int d=R[r][i]-K[k][i];if(d<0){ok=0;break;}p/=f(d);}
   if(ok){for(int i=0;i<5-t;i++)p/=6;tr[k][trn[k]]=r;trp[k][trn[k]++]=p;if(t==0)P0[r]=p;}}}
 for(int r=0;r<nR;r++){int*c=R[r],a[6];
  for(a[0]=0;a[0]<=c[0];a[0]++)for(a[1]=0;a[1]<=c[1];a[1]++)for(a[2]=0;a[2]<=c[2];a[2]++)for(a[3]=0;a[3]<=c[3];a[3]++)for(a[4]=0;a[4]<=c[4];a[4]++)for(a[5]=0;a[5]<=c[5];a[5]++)sub[r][subn[r]++]=kidx[a[0]][a[1]][a[2]][a[3]][a[4]][a[5]];
  int sum=0,m=0,e=0,two=0,run=0,best=0;for(int i=0;i<6;i++){sum+=c[i]*(i+1);if(c[i]>m){m=c[i];e=i+1;}if(c[i]==2)two=1;run=c[i]?run+1:0;if(run>best)best=run;S[r][i]=c[i]*(i+1);}
  S[r][6]=m>=3?3*e:0;S[r][7]=m>=4?4*e:0;S[r][8]=(m==3&&two)?25:0;S[r][9]=best>=4?30:0;S[r][10]=best>=5?40:0;S[r][11]=m==5?50:0;S[r][12]=sum;}
 for(int m=1;m<8192;m++)for(int u=0;u<64;u++){
  float a[252],e[462];
  for(int r=0;r<nR;r++){float b=-1;for(int c=0;c<13;c++)if(m>>c&1){int s=S[r][c],nu=u,x=s;if(c<6){nu=u+s>63?63:u+s;if(u<63&&nu==63)x+=35;}float v=x+V[m^(1<<c)][nu];if(v>b)b=v;}a[r]=b;}
  for(int g=0;g<2;g++){for(int k=0;k<nK;k++){float s=0;for(int j=0;j<trn[k];j++)s+=trp[k][j]*a[tr[k][j]];e[k]=s;}
   for(int r=0;r<nR;r++){float b=-1;for(int j=0;j<subn[r];j++)if(e[sub[r][j]]>b)b=e[sub[r][j]];a[r]=b;}}
  float s=0;for(int r=0;r<nR;r++)s+=P0[r]*a[r];V[m][u]=s;}
 fprintf(stderr,"%d %d optimal %f\n",nR,nK,V[8191][0]);fwrite(V,4,8192*64,stdout);}
