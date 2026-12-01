package uz.mymessenger

import android.content.Context
import android.content.SharedPreferences
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import org.json.JSONObject
import java.net.URLEncoder

sealed class Screen {
    object Login : Screen()
    data class Register(val phone: String) : Screen()
    object Chats : Screen()
    object Search : Screen()
    data class Conversation(val user: User) : Screen()
}

object AppState {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    private lateinit var prefs: SharedPreferences
    private var inited = false
    private var socket: WebSocket? = null
    private var wantSocket = false

    var screen by mutableStateOf<Screen>(Screen.Login)
    var me by mutableStateOf<User?>(null)
    var loading by mutableStateOf(false)
    var error by mutableStateOf<String?>(null)
    var chats by mutableStateOf<List<Chat>>(emptyList())
    var messages by mutableStateOf<List<Msg>>(emptyList())
    var results by mutableStateOf<List<User>>(emptyList())

    fun init(ctx: Context) {
        if (inited) return
        inited = true
        prefs = ctx.getSharedPreferences("messenjer", Context.MODE_PRIVATE)
        prefs.getString("base", null)?.let { Api.base = it }
        prefs.getString("user", null)?.let {
            try {
                me = JSONObject(it).toUser()
            } catch (e: Exception) {
                me = null
            }
        }
        if (me != null) {
            screen = Screen.Chats
            startSession()
        }
    }

    private fun launchSafe(block: suspend () -> Unit): Job = scope.launch {
        loading = true
        error = null
        try {
            block()
        } catch (e: ApiException) {
            error = e.message
        } catch (e: Exception) {
            error = "Xatolik: ${e.message}"
        }
        loading = false
    }

    // ---------- Kirish / ro'yxatdan o'tish ----------

    fun saveServer(url: String) {
        var u = url.trim().trimEnd('/')
        if (u.isEmpty()) return
        if (!u.startsWith("http")) u = "http://$u"
        Api.base = u
        prefs.edit().putString("base", u).apply()
    }

    fun checkPhone(phoneRaw: String) {
        val phone = phoneRaw.filter { it.isDigit() }
        launchSafe {
            val r = Api.post("/check", JSONObject().put("phone", phone))
            if (r.getBoolean("exists")) {
                loginWith(r.getJSONObject("user").toUser())
            } else {
                screen = Screen.Register(phone)
            }
        }
    }

    fun register(phone: String, first: String, last: String, username: String) {
        launchSafe {
            val body = JSONObject()
                .put("phone", phone)
                .put("first_name", first)
                .put("last_name", last)
                .put("username", username)
            val r = Api.post("/register", body)
            loginWith(r.getJSONObject("user").toUser())
        }
    }

    private fun loginWith(u: User) {
        me = u
        prefs.edit().putString("user", u.toJson().toString()).apply()
        screen = Screen.Chats
        startSession()
    }

    fun logout() {
        wantSocket = false
        socket?.cancel()
        socket = null
        prefs.edit().remove("user").apply()
        me = null
        chats = emptyList()
        messages = emptyList()
        results = emptyList()
        error = null
        screen = Screen.Login
    }

    // ---------- Navigatsiya ----------

    fun openSearch() {
        error = null
        results = emptyList()
        screen = Screen.Search
    }

    fun back() {
        error = null
        screen = when (screen) {
            is Screen.Register -> Screen.Login
            else -> Screen.Chats
        }
        if (screen is Screen.Chats) loadChats()
    }

    fun openConversation(u: User) {
        error = null
        messages = emptyList()
        screen = Screen.Conversation(u)
        scope.launch { loadMessages(u.id) }
    }

    // ---------- Ma'lumotlar ----------

    fun loadChats() {
        scope.launch { refreshChats() }
    }

    private suspend fun refreshChats() {
        val t = me?.token ?: return
        try {
            val arr = Api.get("/chats", t).getJSONArray("chats")
            chats = (0 until arr.length()).map { i ->
                val o = arr.getJSONObject(i)
                Chat(
                    user = o.getJSONObject("user").toUser(),
                    lastText = o.getString("text"),
                    ts = o.getLong("ts"),
                    mine = o.getBoolean("mine")
                )
            }
        } catch (e: ApiException) {
            if (e.code == 401) logout()
        } catch (e: Exception) {
            // jim
        }
    }

    private suspend fun loadMessages(userId: Int) {
        val t = me?.token ?: return
        try {
            val arr = Api.get("/messages/$userId", t).getJSONArray("messages")
            val list = (0 until arr.length()).map { arr.getJSONObject(it).toMsg() }
            val s = screen
            if (s is Screen.Conversation && s.user.id == userId) messages = list
        } catch (e: Exception) {
            error = e.message
        }
    }

    suspend fun doSearch(q: String) {
        val t = me?.token ?: return
        val query = q.trim()
        if (query.isEmpty()) {
            results = emptyList()
            return
        }
        try {
            val r = Api.get("/search?q=" + URLEncoder.encode(query, "UTF-8"), t)
            val arr = r.getJSONArray("users")
            results = (0 until arr.length()).map { arr.getJSONObject(it).toUser() }
        } catch (e: ApiException) {
            if (e.code == 401) logout()
        } catch (e: Exception) {
            // jim
        }
    }

    fun sendMessage(text: String) {
        val s = screen as? Screen.Conversation ?: return
        val t = me?.token ?: return
        val clean = text.trim()
        if (clean.isEmpty()) return
        error = null
        scope.launch {
            try {
                val body = JSONObject().put("to", s.user.id).put("text", clean)
                val r = Api.post("/send", body, t)
                val m = r.getJSONObject("message").toMsg()
                if (messages.none { it.id == m.id }) messages = messages + m
                refreshChats()
            } catch (e: Exception) {
                error = e.message
            }
        }
    }

    // ---------- Real vaqt (WebSocket) ----------

    private fun startSession() {
        wantSocket = true
        connect()
        loadChats()
    }

    private fun connect() {
        val t = me?.token ?: return
        socket?.cancel()
        socket = Api.openSocket(t, object : WebSocketListener() {
            override fun onOpen(webSocket: WebSocket, response: Response) {
                scope.launch {
                    refreshChats()
                    val s = screen
                    if (s is Screen.Conversation) loadMessages(s.user.id)
                }
            }

            override fun onMessage(webSocket: WebSocket, text: String) {
                scope.launch { onIncoming(text) }
            }

            override fun onClosed(webSocket: WebSocket, code: Int, reason: String) {
                scheduleReconnect(webSocket)
            }

            override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
                scheduleReconnect(webSocket)
            }
        })
    }

    private fun scheduleReconnect(ws: WebSocket) {
        if (ws !== socket) return
        scope.launch {
            delay(3000)
            if (wantSocket && ws === socket) connect()
        }
    }

    private suspend fun onIncoming(text: String) {
        try {
            val j = JSONObject(text)
            if (j.optString("type") == "msg") {
                val m = j.getJSONObject("message").toMsg()
                val s = screen
                if (s is Screen.Conversation && (m.from == s.user.id || m.to == s.user.id)) {
                    if (messages.none { it.id == m.id }) messages = messages + m
                }
                refreshChats()
            }
        } catch (e: Exception) {
            // jim
        }
    }
}
