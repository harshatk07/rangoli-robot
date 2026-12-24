// RANGOLI v2 BLE diagnostic-only firmware.
// No GPIO configured, no motor/servo output, no motion command and no auto-start.
// This firmware must not be treated as physical robot control firmware.
#include <Arduino.h>
#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLEUtils.h>
#include <mutex>
#include "protocol.hpp"
#include "motion_model.hpp"

const char* SERVICE="67980000-184b-4f25-aa1a-35f9fbcc0010";
const char* STATUS="67980001-184b-4f25-aa1a-35f9fbcc0010";
const char* CONTROL="67980002-184b-4f25-aa1a-35f9fbcc0010";
rangoli::Receiver receiver;
std::mutex lock;
BLECharacteristic* statusCharacteristic=nullptr;
void publish(){if(statusCharacteristic)statusCharacteristic->setValue(receiver.status());}
class ControlCallbacks:public BLECharacteristicCallbacks{
 void onWrite(BLECharacteristic* c) override{
  std::lock_guard<std::mutex> guard(lock);
  const auto data=c->getValue();
  receiver.accept(reinterpret_cast<const uint8_t*>(data.c_str()),data.length(),millis());publish();
 }
};
class ServerCallbacks:public BLEServerCallbacks{
 void onConnect(BLEServer*) override{std::lock_guard<std::mutex> guard(lock);receiver.reset();publish();}
 void onDisconnect(BLEServer*) override{
  {std::lock_guard<std::mutex> guard(lock);receiver.reset();publish();}
  BLEDevice::startAdvertising();
 }
};
void setup(){
 Serial.begin(115200);
 BLEDevice::init("RANGOLI_V2_DIAG");
 auto* server=BLEDevice::createServer();server->setCallbacks(new ServerCallbacks());
 auto* service=server->createService(SERVICE);
 statusCharacteristic=service->createCharacteristic(STATUS,BLECharacteristic::PROPERTY_READ);
 auto* control=service->createCharacteristic(CONTROL,BLECharacteristic::PROPERTY_WRITE);
 control->setCallbacks(new ControlCallbacks());publish();service->start();
 auto* adv=BLEDevice::getAdvertising();adv->addServiceUUID(SERVICE);adv->setScanResponse(true);BLEDevice::startAdvertising();
 Serial.println("RANGOLI V2 diagnostics: motion locked; no actuator GPIOs configured");
}
void loop(){ {std::lock_guard<std::mutex> guard(lock);auto before=receiver.state();receiver.tick(millis());if(before!=receiver.state())publish();}delay(10);}
