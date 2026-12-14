"use strict";
const picker = document.querySelector("#installer");
if (picker) {
  const output = document.querySelector("#verification");
  const expected = document.querySelector("#digest").textContent.trim();
  const size = 411745022;
  picker.addEventListener("change", async () => {
    const file = picker.files[0];
    output.className = "";
    output.textContent = "";
    if (!file) return;
    if (file.size !== size) {
      output.textContent = "Размер не совпадает с официальной сборкой 1.1.0.";
      output.className = "fail";
      return;
    }
    if (!globalThis.crypto?.subtle) {
      output.textContent = "Проверка работает на странице с HTTPS.";
      return;
    }
    picker.disabled = true;
    output.textContent = "Считаю SHA-256…";
    try {
      const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
      const actual = Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2, "0")).join("");
      output.className = actual === expected ? "pass" : "fail";
      output.textContent = actual === expected ? "SHA-256 совпадает со сборкой 1.1.0." : "SHA-256 не совпадает. Это другой файл.";
    } catch {
      output.textContent = "Файл не удалось прочитать. Попробуй ещё раз.";
    } finally {
      picker.disabled = false;
    }
  });
}