#pragma once
#include <array>
#include <cstddef>
#include <cstdint>
#include <cstring>

namespace rangoli {
constexpr std::size_t kMaxJobBytes=32768;
inline uint32_t read32(const uint8_t* p){return uint32_t(p[0])|(uint32_t(p[1])<<8)|(uint32_t(p[2])<<16)|(uint32_t(p[3])<<24);}
inline uint32_t fnvByte(uint32_t h,uint8_t b){return (h^b)*16777619u;}
// RAM-only test protocol. It is intentionally incapable of starting actuators.
class Receiver {
 public:
 enum class State {Locked,Receiving,Verified,Error};
 void reset(){state_=State::Locked;size_=expected_=seq_=0;hash_=2166136261u;declared_=0;}
 void tick(uint32_t now){if(state_==State::Receiving&&uint32_t(now-last_)>3000u)reset();}
 bool accept(const uint8_t* p,std::size_t n,uint32_t now){
  if(n==4&&std::memcmp(p,"STOP",4)==0){reset();return true;}
  if(n==9&&p[0]=='B'){reset();expected_=read32(p+1);declared_=read32(p+5);if(expected_==0||expected_>kMaxJobBytes)return fail();state_=State::Receiving;last_=now;return true;}
  if(state_!=State::Receiving)return fail();
  if(n>=4&&n<=20&&p[0]=='D'){
   const uint32_t seq=uint32_t(p[1])|(uint32_t(p[2])<<8);
   if(seq!=seq_||size_+n-3>expected_)return fail();
   for(std::size_t i=3;i<n;i++){buffer_[size_++]=p[i];hash_=fnvByte(hash_,p[i]);}
   ++seq_;last_=now;return true;
  }
  if(n==1&&p[0]=='E'&&size_==expected_&&hash_==declared_){state_=State::Verified;return true;}
  return fail();
 }
 const char* status()const{
  switch(state_){case State::Locked:return "R2:LOCKED";case State::Receiving:return "R2:RX";case State::Verified:return "R2:VERIFIED";default:return "R2:ERROR";}
 }
 State state()const{return state_;}
 std::size_t size()const{return size_;}
 private:
 bool fail(){reset();state_=State::Error;return false;}
 State state_=State::Locked;std::array<uint8_t,kMaxJobBytes> buffer_{};std::size_t size_=0,expected_=0;uint32_t seq_=0,hash_=2166136261u,declared_=0,last_=0;
};
}
