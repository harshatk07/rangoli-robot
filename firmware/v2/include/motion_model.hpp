#pragma once
#include <cmath>
#include <algorithm>
namespace rangoli {
constexpr double pi=3.14159265358979323846;
inline double wrap(double a){return std::atan2(std::sin(a),std::cos(a));}
// Pure, testable mathematical building blocks; intentionally not connected to outputs.
struct Calibration {
 double wheelDiameter=43.,track=0.,countsLeft=0.,countsRight=0.,gateOpen[3]={-1,-1,-1},gateOff[3]={-1,-1,-1};
 bool wiringReviewed=false,driverVerified=false,encoderVoltageVerified=false,powderVerified=false;
 bool valid()const{
  if(!wiringReviewed||!driverVerified||!encoderVoltageVerified||!powderVerified||!std::isfinite(wheelDiameter)||wheelDiameter<=0||!std::isfinite(track)||track<=0||!std::isfinite(countsLeft)||countsLeft<=0||!std::isfinite(countsRight)||countsRight<=0)return false;
  for(int i=0;i<3;++i)if(!std::isfinite(gateOpen[i])||!std::isfinite(gateOff[i])||gateOpen[i]<0||gateOpen[i]>180||gateOff[i]<0||gateOff[i]>180||gateOpen[i]==gateOff[i])return false;
  return true;
 }
};
struct Pose{double x=0,y=0,heading=0;};
inline bool updateOdometry(Pose& p,double leftCounts,double rightCounts, const Calibration& c){
 if(!std::isfinite(c.track)||!std::isfinite(c.wheelDiameter)||!std::isfinite(c.countsLeft)||!std::isfinite(c.countsRight)||!std::isfinite(leftCounts)||!std::isfinite(rightCounts)||c.track<=0||c.wheelDiameter<=0||c.countsLeft<=0||c.countsRight<=0)return false;
 const double l=leftCounts*pi*c.wheelDiameter/c.countsLeft,r=rightCounts*pi*c.wheelDiameter/c.countsRight;
 const double da=(r-l)/c.track,ds=(r+l)*.5;
 if(std::abs(da)<1e-8){p.x+=ds*std::cos(p.heading);p.y+=ds*std::sin(p.heading);}
 else {const double rad=ds/da;p.x+=rad*(std::sin(p.heading+da)-std::sin(p.heading));p.y+=rad*(std::cos(p.heading)-std::cos(p.heading+da));}
 p.heading=wrap(p.heading+da);return true;
}
inline int quadrature(unsigned oldAB,unsigned newAB){constexpr int states[16]={0,1,-1,0,-1,0,0,1,1,0,0,-1,0,-1,1,0};return states[((oldAB&3u)<<2)|(newAB&3u)];}
struct PID{
 double kp=0,ki=0,kd=0,limit=1,integral=0,previous=0;bool initialized=false;
 void reset(){integral=previous=0;initialized=false;}
 double step(double error,double dt){
  if(!(dt>0&&dt<=1&&limit>0)||!std::isfinite(dt)||!std::isfinite(error)||!std::isfinite(kp)||!std::isfinite(ki)||!std::isfinite(kd)||!std::isfinite(limit)){reset();return 0;}
  const double derivative=initialized?(error-previous)/dt:0,trial=ki!=0?std::clamp(integral+error*dt,-limit/std::abs(ki),limit/std::abs(ki)):0;
  const double raw=kp*error+ki*trial+kd*derivative;
  if(std::abs(raw)<=limit||raw*error<0)integral=trial;
  previous=error;initialized=true;return std::clamp(kp*error+ki*integral+kd*derivative,-limit,limit);
 }
};
}
