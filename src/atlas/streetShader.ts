export const streetVertex=`#version 300 es
precision highp float;
layout(location=0) in vec4 point;
uniform vec4 screen; // viewport, terrain displacement, terrain origin
uniform vec4 camera; // cosine, sine, horizontal and vertical scale
uniform vec4 tile;   // relative centre, precision, line width
uniform vec4 mode;   // pass, building lift, metres per WU, night
uniform vec4 cell;   // UV origin, inverse span, sampled flag
uniform sampler2D relief;
out vec3 grade;
out float distanceFade;
void main() {
  vec2 offset=point.xy/tile.z;
  float z=0.;
  grade=vec3(1.,-1.,0.);
  if(mode.x==1.) {
    offset+=point.zw*tile.w/(8192.*camera.z);
  } else if(mode.x>1.) {
    float h=point.z*.1;
    if(mode.x==3.) {
      offset+=vec2(.53,.36)*h/mode.z;
    } else {
      bool wall=point.w<1600.;
      float roof=(point.w-2000.)/155.;
      float tone=wall?(point.w*.001):mix(mix(.92,1.02,roof),mix(.81,1.12,roof),mode.w);
      grade=vec3(tone,wall?h:-1.,wall?dot(point.xy,vec2(1.,.69))*mode.z/tile.z:-1.);
      z=h*mode.y;
    }
  }
  float edge=max(2.,float(textureSize(relief,0).x));
  vec2 uv=((cell.xy+offset*cell.z)*(edge-2.)+1.)/edge;
  float a=textureLod(relief,uv,0.).a*cell.w;
  z+=(a*a*4096.-screen.w)*screen.z;
  offset+=tile.xy;
  vec2 pos=vec2(dot(offset,vec2(camera.x,-camera.y)),dot(offset,camera.yx));
  float depth=mode.x==2.?(-pos.y-point.z*.025/mode.z)/64.:0.;
  distanceFade=smoothstep(-.37,.34,(z-pos.y*camera.w)/screen.y)*smoothstep(.15,.8,1.-camera.w/camera.z);
  gl_Position=vec4(2.*pos.x*camera.z/screen.x,-2.*(pos.y*camera.w-z)/screen.y,depth,1.);
}`;
export const streetFragment=`#version 300 es
precision highp float;
uniform vec4 tint;
uniform vec4 mode;
uniform vec4 camera;
in vec3 grade;
in float distanceFade;
out vec4 color;
void main() {
  vec3 rgb=tint.rgb*grade.x;
  if(mode.x==2. && grade.y>=0.) {
    float stepY=grade.y/3.3;
    float stepX=grade.z/3.6;
    float pane=smoothstep(.16,.31,fract(stepY))*smoothstep(.12,.26,1.-fract(stepY))
              *smoothstep(.11,.23,fract(stepX))*smoothstep(.09,.18,1.-fract(stepX));
    float phase=fract(17.3*sin(dot(floor(vec2(stepX,stepY)),vec2(.79,1.47))));
    float windows=smoothstep(.26,1.13,camera.z/mode.z)*pane;
    vec3 glow=mix(vec3(1.,.67,.36),vec3(1.,.95,.76),phase*.85);
    vec3 glass=mode.w>.5&&phase>.69?glow:rgb*mix(.60,.93,phase);
    rgb=mix(rgb,glass,windows);
    rgb*=mix(.80,1.,smoothstep(0.,14.,grade.y));
  }
  if(mode.x==2.) {
    vec3 fog=mix(vec3(.99,.94,.84),vec3(.46,.54,.76),mode.w);
    rgb=mix(rgb,fog,distanceFade*.29);
  }
  color=vec4(rgb,tint.a);
}`;
