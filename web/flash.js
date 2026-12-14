// Страница прошивки: меню языка (как на главной). Сама прошивка — кнопка ESP Web Tools (vendor/esp-web-tools):
// она открывает системное окно выбора порта и пишет firmware/micro-qwen3-esp32s3-v1.2.2.bin по Web Serial.
import './nav.js';   // шапка: меню языка и «Поддержать»
const $ = (id) => document.getElementById(id), L = window.MQ_LANG || 'en';
