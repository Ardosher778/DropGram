package uz.mymessenger

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import org.json.JSONObject
import java.io.IOException
import java.util.concurrent.TimeUnit

// Server manzilini shu yerda o'zgartiring (yoki ilovaning kirish ekranida "Server manzili" orqali)
const val DEFAULT_SERVER = "http://192.168.1.10:8000"

class ApiException(message: String, val code: Int = 0) : Exception(message)

object Api {
    var base: String = DEFAULT_SERVER

    private val client = OkHttpClient.Builder()
        .pingInterval(25, TimeUnit.SECONDS)
        .connectTimeout(10, TimeUnit.SECONDS)
        .build()

    private val jsonType = "application/json; charset=utf-8".toMediaType()

    private suspend fun call(req: Request): JSONObject = withContext(Dispatchers.IO) {
        val body: String = try {
            client.newCall(req).execute().use { r ->
                val text = r.body?.string().orEmpty()
                if (!r.isSuccessful) {
                    val detail = try {
                        JSONObject(text).optString("detail")
                    } catch (e: Exception) {
                        ""
                    }
                    throw ApiException(if (detail.isNotEmpty()) detail else "Xato: ${r.code}", r.code)
                }
                text
            }
        } catch (e: IOException) {
            throw ApiException("Serverga ulanib bo'lmadi")
        }
        JSONObject(body)
    }

    suspend fun post(path: String, json: JSONObject, token: String? = null): JSONObject {
        val b = Request.Builder().url(base + path).post(json.toString().toRequestBody(jsonType))
        if (token != null) b.header("Authorization", "Bearer $token")
        return call(b.build())
    }

    suspend fun get(path: String, token: String): JSONObject {
        val b = Request.Builder().url(base + path).get().header("Authorization", "Bearer $token")
        return call(b.build())
    }

    fun openSocket(token: String, listener: WebSocketListener): WebSocket {
        val url = base.replaceFirst("http", "ws") + "/ws?token=" + token
        return client.newWebSocket(Request.Builder().url(url).build(), listener)
    }
}
