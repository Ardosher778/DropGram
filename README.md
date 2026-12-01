# Messenjer

Telegramga o'xshash shaxsiy messenjer: raqam bilan kirish (SMS yo'q), ism/familya/username, qidirish, real vaqtli chat.

## Server
```
cd server
pip install -r requirements.txt
uvicorn server:app --host 0.0.0.0 --port 8000
```
Faqat BITTA jarayon bilan ishga tushiring (`--workers` ishlatmang).

## Ilova (APK)
1. Hamma fayllarni GitHub repoga yuklang (`.github` papkasi ham).
2. GitHub -> Actions -> "Build APK" -> tugagach "messenjer-apk" artifactini yuklab oling (ichida app-debug.apk).
3. `Api.kt` ichidagi `DEFAULT_SERVER` ni o'z serveringiz manziliga almashtiring, yoki ilovaning kirish ekranida "Server manzili" orqali kiriting.
