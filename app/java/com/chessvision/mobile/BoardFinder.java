package com.chessvision.mobile;

import java.util.*;

/** Locate alternating grid intersections before running either piece classifier. */
final class BoardFinder {
    record Box(int x,int y,int w,int h) {}
    record Peak(int x,int y,int sign,int strength) {}
    private int width,height;
    // Fit a perspective transform from detected inner intersections, in board units.
    double[] projection(int w,int h){
        if(fit==null)return null;
        double[][] system=new double[8][9];
        int used=0;
        for(int r=-3;r<=3;r++)for(int f=-3;f<=3;f++){
            double x=fit[0]+f*fit[2]+r*fit[4],y=fit[1]+f*fit[3]+r*fit[5];
            Peak point=null;
            double best=.33*Math.min(fit[2],fit[5]);
            for(Peak p:anchors){
                if(p.sign!=(((r+f)&1)==0?1:-1))continue;
                double d=Math.hypot(p.x-x,p.y-y);
                if(d<best){best=d;point=p;}
            }
            if(point==null)continue;
            double u=(point.x+.5)/width,v=(point.y+.5)/height;
            for(double[] a:new double[][]{{f,r,1,0,0,0,-u*f,-u*r,u},{0,0,0,f,r,1,-v*f,-v*r,v}})
                for(int i=0;i<8;i++)for(int j=0;j<=8;j++)system[i][j]+=a[i]*a[j];
            used++;
        }
        if(used<14)return null;
        for(int i=0;i<8;i++){
            int k=i;
            for(int j=i+1;j<8;j++)if(Math.abs(system[j][i])>Math.abs(system[k][i]))k=j;
            double[] tmp=system[k];system[k]=system[i];system[i]=tmp;
            double d=system[i][i];if(Math.abs(d)<1e-8)return null;
            for(int j=i;j<9;j++)system[i][j]/=d;
            for(int a=0;a<8;a++)if(a!=i){
                double factor=system[a][i];for(int j=i;j<9;j++)system[a][j]-=factor*system[i][j];
            }
        }
        double[] matrix=new double[8];
        for(int i=0;i<8;i++)matrix[i]=system[i][8]*(i<3?w:i<6?h:1);
        return 4*(Math.abs(matrix[6])+Math.abs(matrix[7]))<.5?matrix:null;
    }
    private int[] gray,heat;
    private double score;
    private double[] fit;
    private List<Peak> anchors=Collections.emptyList();
    private static int light(int p){return (3*((p>>16)&255)+6*((p>>8)&255)+(p&255))/10;}

    Box find(int[] rgb,int w,int h){
        return find(rgb,w,h,260);
    }
    Box find(int[] rgb,int w,int h,int resolution){
        return locate((x,y)->light(rgb[y*w+x]),w,h,resolution);
    }
    interface Luminance {int sample(int x,int y);}
    Box locate(Luminance image,int w,int h,int resolution){
        width=Math.min(resolution,w);height=h*width/w;
        double scale=w/(double)width;
        gray=new int[width*height];heat=new int[gray.length];score=0;fit=null;
        for(int y=0;y<height;y++)for(int x=0;x<width;x++)
            gray[y*width+x]=image.sample((int)((x+.5)*scale),(int)((y+.5)*scale));
        ArrayList<Peak> points=new ArrayList<>();
        for(int y=4;y<height-4;y++)for(int x=4;x<width-4;x++){
            int at=y*width+x;
            int v=saddle(at,2),b=saddle(at,4);
            if(v*b<=0)continue;
            int response=(v+b)/2;
            if(Math.abs(response)>=20)points.add(new Peak(x,y,Integer.signum(response),Math.abs(response)));
        }
        points.sort((a,b)->Integer.compare(b.strength,a.strength));
        List<Peak> peaks=new ArrayList<>();
        anchors=peaks;
        for(Peak p:points){
            if(heat[p.y*width+p.x]!=0)continue;
            peaks.add(p);
            for(int j=-3;j<=3;j++)for(int i=-3;i<=3;i++){
                int key=(p.y+j)*width+p.x+i;
                int value=p.sign*(12-i*i-j*j);
                if(i*i+j*j<12&&Math.abs(value)>Math.abs(heat[key]))heat[key]=value;
            }
            if(peaks.size()==140)break;
        }
        for(Peak a:peaks){
            for(Peak b:peaks){
                int dx=b.x-a.x,dy=b.y-a.y;
                if(dx<6||dx>width/7||Math.abs(dy)>dx*.53||a.sign==b.sign)continue;
                for(Peak c:peaks){
                    int vx=c.x-a.x,vy=c.y-a.y;
                    if(vy<Math.max(5,dx*.46)||vy>dx*1.35||Math.abs(vx)>vy*.53||a.sign==c.sign)continue;
                    if(Math.abs(dx*vx+dy*vy)>.45*dx*vy)continue;
                    if(match(a.x+dx+vx,a.y+dy+vy,a.sign)<2)continue;
                    // Guess which inner intersection anchors the observed cell.
                    for(int j=-2;j<=1;j++)for(int i=-2;i<=1;i++){
                        if((((i+j)&1)==0)!=(a.sign>0))continue;
                        int x=a.x-i*dx-j*vx,y=a.y-i*dy-j*vy;
                        if(x<3.5*dx||y<3.5*vy||x>width-3.5*dx||y>height-3.5*vy)continue;
                        int sum=0;
                        for(int r=-3;r<=3;r++)for(int f=-3;f<=3;f++)
                            sum+=match(x+f*dx+r*vx,y+f*dy+r*vy,((r+f)&1)==0?1:-1);
                        if(sum>score){score=sum;fit=new double[]{x,y,dx,dy,vx,vy};}
                    }
                }
            }
        }
        if(fit==null||score<90)return null;
        refine();
        double rx=4*(Math.abs(fit[2])+Math.abs(fit[4])),ry=4*(Math.abs(fit[3])+Math.abs(fit[5]));
        int l=(int)Math.round((fit[0]-rx+.5)*scale),t=(int)Math.round((fit[1]-ry+.5)*scale);
        int r=(int)Math.round((fit[0]+rx+.5)*scale),b=(int)Math.round((fit[1]+ry+.5)*scale);
        if(l<-.08*w||r>w*1.08||t<-.08*h||b>h*1.08||r-l<Math.min(150,w*.14)||b-t<Math.min(110,w*.11))return null;
        l=Math.max(0,l);t=Math.max(0,t);
        return new Box(l,t,Math.min(w,r)-l,Math.min(h,b)-t);
    }
    private int saddle(int at,int n){
        int a=gray[at-n*width-n],b=gray[at-n*width+n],c=gray[at+n*width-n],d=gray[at+n*width+n];
        return Math.max(0,Math.min(a,d)-Math.max(b,c))-Math.max(0,Math.min(b,c)-Math.max(a,d));
    }
    private int match(int x,int y,int sign){
        return x<0||y<0||x>=width||y>=height?0:Math.max(0,sign*heat[y*width+x]);
    }
    private double quality(){
        double total=0;
        for(int r=-3;r<=3;r++)for(int f=-3;f<=3;f++){
            double x=fit[0]+f*fit[2]+r*fit[4],y=fit[1]+f*fit[3]+r*fit[5];
            int u=(int)x,v=(int)y,s=((r+f)&1)==0?1:-1;
            double a=x-u,b=y-v;
            total+=(1-b)*((1-a)*match(u,v,s)+a*match(u+1,v,s))+b*((1-a)*match(u,v+1,s)+a*match(u+1,v+1,s));
        }
        return total;
    }
    private void refine(){
        double best=quality();
        for(double step:new double[]{1,.5,.25,.125})
            for(int pass=0;pass<2;pass++)for(int k=0;k<6;k++){
                double old=fit[k],chosen=old;
                for(double d:new double[]{-step,step}){
                    fit[k]=old+d;
                    double value=quality();
                    if(value>best){chosen=fit[k];best=value;}
                }
                fit[k]=chosen;
            }
    }

    // Compare the expected piece colour at a square and its 180-degree counterpart.
    // Several projections cover straight-on views and foreshortened distant ranks.
    static boolean blackBelow(String fen,int[] pixels,int w,int h){
        char[] pieces=new char[64];int n=0;
        for(char c:fen.toCharArray()){
            if(c=='/')continue;
            if(Character.isDigit(c))n+=c-'0';else pieces[n++]=c;
        }
        double total=0;
        for(double inset:new double[]{0,.04,.08,.12}){
            for(double tilt:new double[]{0,.12,.24}){
                double evidence=0;
                for(int i=0;i<64;i++){
                    int diff=colour(pieces[i])-colour(pieces[63-i]);
                    if(diff==0)continue;
                    double dark=255,bright=0,sum=0,edge=0;
                    for(int a=-2;a<=2;a++)for(int b=-2;b<=2;b++){
                        double row=(i/8+.5+.145*a)/8;
                        double col=(i%8+.5+.145*b)/8;
                        double v=row/(1+tilt*(1-row));
                        int x=(int)(w*(.5+(col-.5)*(1-2*inset)*(1-tilt*(1-v))));
                        int y=(int)(h*(inset+(1-2*inset)*v));
                        int l=light(pixels[y*w+x]);
                        dark=Math.min(l,dark);bright=Math.max(l,bright);
                        sum+=l;
                        if(Math.abs(a)==2||Math.abs(b)==2)edge+=l;
                    }
                    // Near and opposite squares share the same checker colour.
                    // Uniform board colour cancels in the paired sum.
                    evidence+=diff*(sum/25+.35*(bright+dark)+.4*(sum/25-edge/16));
                }
                total+=evidence;
            }
        }
        return total<0;
    }
    private static int colour(char p){return p==0?0:Character.isUpperCase(p)?1:-1;}
}
