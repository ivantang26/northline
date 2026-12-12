export const circleReveal = `
  uniform float uRevealSmoothness;
  void main(){
    vec3 a = texture2D(uFrom,vUv).rgb;
    vec3 b = texture2D(uTo,vUv).rgb;
    float d = length((vUv-.5)*vec2(uAspect,1.));
    float r = mix(-.4,length(vec2(.5))*max(uAspect,1.)+.4,uProgress);
    float softness = uRevealSmoothness-(1.-dot(a,vec3(.2126,.7152,.0722)))*.3;
    gl_FragColor = vec4(mix(a,b,1.-smoothstep(r-softness,r+softness,d)),1.);
  }`;

export const lineWipe = `
  uniform float uAngle, uLineAnimationDuration;
  void main(){
    vec2 mirrorUV = vec2(vUv.x-1.,vUv.y);
    float a = uAngle*(1.-clamp(uProgress/uLineAnimationDuration,0.,1.));
    vec2 coords = mat2(cos(a),-sin(a),sin(a),cos(a))*mirrorUV;
    vec3 fromCol = texture2D(uFrom,vUv).rgb;
    vec3 toCol = texture2D(uTo,vUv).rgb;
    gl_FragColor = vec4(mix(fromCol,toCol,1.-smoothstep(-.001,.001,coords.y-uProgress)),1.);
  }`;

export const magnify = `
  uniform vec2 uOrigin;
  uniform float uLensRadius, uStop;
  uniform float uRevealSmoothness, uDistortionToAmount, uDistortionExponent, uBeginUndistort;
  uniform float uNoiseScale, uNoiseStrength, uNoiseSpeed, uZoomMaxScale, uZoomMinScale, uZoomRadiusEndPoint;
  uniform float uRippleAmplitude, uRippleSpeed, uRippleFrequency, uRipplePadding, uRippleSmoothness;
  uniform float uStartUnripple, uRippleStart, uRippleShakeEnd, uRippleShakeAmount;
  void main(){
    float p = uProgress;
    vec2 scale = vec2(uAspect,1.);
    vec2 d = (vUv-uOrigin)*scale;
    float len = length(d);
    float corner = length(max(uOrigin,1.-uOrigin))*max(uAspect,1.);
    // Fit the feathered edge inside the physical SVG on portrait and wide screens.
    float fit = min(p/uStop, (1.-p)/(1.-uStop));
    float r = corner*p + fit*(uLensRadius+uRevealSmoothness-corner*uStop);
    float mask = smoothstep(r-2.*uRevealSmoothness,r-uRevealSmoothness,len);
    vec2 fromUV = uOrigin+(vUv-uOrigin)*mix(1.,1./uZoomMaxScale,p);
    float fraction = clamp(len/max(.0001,r),0.,1.);
    float undo = 1.-clamp((p-uBeginUndistort)/(1.-uBeginUndistort),0.,1.);
    float noise = sin(d.x*uNoiseScale+uTime*uNoiseSpeed)*sin(d.y*uNoiseScale-uTime*uNoiseSpeed);
    float pinch = (uDistortionToAmount+noise*uNoiseStrength)*undo*pow(fraction,uDistortionExponent);
    float zoom = mix(mix(uZoomMinScale,1.,p),1.,clamp(fraction/uZoomRadiusEndPoint,0.,1.));
    float shake = max(0.,1.-p/uRippleShakeEnd)*uRippleShakeAmount;
    float amplitude = uRippleAmplitude*smoothstep(0.,uRippleStart,p)*(1.-smoothstep(uStartUnripple,1.,p));
    amplitude *= smoothstep(uRipplePadding,uRipplePadding+uRippleSmoothness,len);
    float wave = cos(len*uRippleFrequency-uTime*uRippleSpeed+shake)*amplitude;
    vec2 toUV = uOrigin+(d*zoom*(1.+pinch)+d/max(len,.0001)*wave)/scale;
    vec3 col = mix(texture2D(uFrom,fromUV).rgb,texture2D(uTo,toUV).rgb,1.-mask);
    gl_FragColor = vec4(col,1.);
  }`;
