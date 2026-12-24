#include "../../firmware/v2/include/protocol.hpp"
#include "../../firmware/v2/include/motion_model.hpp"
#include <cassert>
#include <cmath>
#include <cstdio>
using namespace rangoli;
int main(){
 Receiver r; uint8_t bytes[]={1,2,3,4,5};uint32_t hash=2166136261u;for(auto b:bytes)hash=fnvByte(hash,b);
 uint8_t begin[9]={'B',5,0,0,0,uint8_t(hash),uint8_t(hash>>8),uint8_t(hash>>16),uint8_t(hash>>24)};
 uint8_t data[]={'D',0,0,1,2,3,4,5};uint8_t end[]={'E'};uint8_t stop[]={'S','T','O','P'};
 assert(r.accept(begin,9,0));assert(r.accept(data,8,1));assert(r.accept(end,1,2));assert(r.state()==Receiver::State::Verified);assert(r.size()==5);
 assert(r.accept(stop,4,3));assert(r.state()==Receiver::State::Locked);assert(r.size()==0);
 assert(r.accept(begin,9,4));data[1]=1;assert(!r.accept(data,8,5));assert(r.state()==Receiver::State::Error);data[1]=0;
 assert(r.accept(begin,9,10));r.tick(3011);assert(r.state()==Receiver::State::Locked);
 assert(r.accept(begin,9,11));data[3]=9;assert(r.accept(data,8,12));assert(!r.accept(end,1,13));data[3]=1;
 begin[3]=1;assert(!r.accept(begin,9,14));begin[3]=0;
 Calibration c;Pose p;assert(!c.valid());assert(!updateOdometry(p,1,1,c));c.track=212;c.countsLeft=c.countsRight=1000;assert(updateOdometry(p,1000,1000,c));assert(std::abs(p.x-43*pi)<1e-6);assert(std::abs(p.y)<1e-6);
 assert(quadrature(0,1)+quadrature(1,3)+quadrature(3,2)+quadrature(2,0)==4);assert(quadrature(0,3)==0);
 PID pid{.kp=0.5,.ki=0.1,.kd=0,.limit=1};for(int i=0;i<100;i++)assert(std::abs(pid.step(10,.01))<=1);assert(pid.step(1,0)==0);
 puts("PASS: receiver integrity/order/timeout/stop, calibration lock, odometry, quadrature, PID limits");
}
