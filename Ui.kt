package uz.mymessenger

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.delay
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

// ---------------- Tema ----------------

@Composable
fun AppTheme(content: @Composable () -> Unit) {
    val colors = if (isSystemInDarkTheme()) {
        darkColorScheme(
            primary = Color(0xFF3A8FC7),
            onPrimary = Color.White,
            primaryContainer = Color(0xFF2B5278),
            onPrimaryContainer = Color.White
        )
    } else {
        lightColorScheme(
            primary = Color(0xFF2AABEE),
            onPrimary = Color.White,
            primaryContainer = Color(0xFFD7F0FF),
            onPrimaryContainer = Color(0xFF0B2A3A)
        )
    }
    MaterialTheme(colorScheme = colors) {
        Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
            content()
        }
    }
}

// ---------------- Umumiy qismlar ----------------

@Composable
fun Header(
    title: String,
    subtitle: String? = null,
    onBack: (() -> Unit)? = null,
    actions: @Composable RowScope.() -> Unit = {}
) {
    Surface(color = MaterialTheme.colorScheme.primary, contentColor = MaterialTheme.colorScheme.onPrimary) {
        Row(
            Modifier
                .fillMaxWidth()
                .padding(horizontal = 8.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            if (onBack != null) {
                TextButton(onClick = onBack) {
                    Text("←", color = MaterialTheme.colorScheme.onPrimary, fontSize = 22.sp)
                }
            } else {
                Spacer(Modifier.width(10.dp))
            }
            Column(Modifier.weight(1f)) {
                Text(title, fontSize = 19.sp, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                if (subtitle != null) Text(subtitle, fontSize = 12.sp, maxLines = 1)
            }
            actions()
        }
    }
}

@Composable
fun Avatar(text: String, size: Int = 48) {
    Box(
        Modifier
            .size(size.dp)
            .clip(CircleShape)
            .background(MaterialTheme.colorScheme.primary),
        contentAlignment = Alignment.Center
    ) {
        Text(
            text,
            color = MaterialTheme.colorScheme.onPrimary,
            fontSize = (size * 0.45f).sp,
            fontWeight = FontWeight.Bold
        )
    }
}

@Composable
fun ErrorText() {
    val e = AppState.error
    if (e != null) {
        Text(e, color = MaterialTheme.colorScheme.error, modifier = Modifier.padding(top = 8.dp))
    }
}

fun timeOf(ts: Long): String = SimpleDateFormat("HH:mm", Locale.getDefault()).format(Date(ts * 1000))

// ---------------- Ilova ----------------

@Composable
fun App() {
    val s = AppState.screen
    BackHandler(enabled = s !is Screen.Login && s !is Screen.Chats) { AppState.back() }
    when (s) {
        is Screen.Login -> LoginScreen()
        is Screen.Register -> RegisterScreen(s.phone)
        is Screen.Chats -> ChatsScreen()
        is Screen.Search -> SearchScreen()
        is Screen.Conversation -> ConversationScreen(s.user)
    }
}

// ---------------- Kirish ----------------

@Composable
fun LoginScreen() {
    var phone by remember { mutableStateOf("") }
    var showServer by remember { mutableStateOf(false) }
    var server by remember { mutableStateOf(Api.base) }

    Column(
        Modifier
            .fillMaxSize()
            .padding(24.dp),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Text("Messenjer", fontSize = 36.sp, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary)
        Spacer(Modifier.height(8.dp))
        Text("Telefon raqamingizni kiriting.\nRaqam yangi bo'lsa, akkaunt ochiladi.", textAlign = TextAlign.Center)
        Spacer(Modifier.height(24.dp))
        OutlinedTextField(
            value = phone,
            onValueChange = { v -> phone = v.filter { c -> c.isDigit() || c == '+' || c == ' ' } },
            label = { Text("Telefon raqam") },
            singleLine = true,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
            modifier = Modifier.fillMaxWidth()
        )
        ErrorText()
        Button(
            onClick = { AppState.checkPhone(phone) },
            enabled = !AppState.loading && phone.count { it.isDigit() } >= 7,
            modifier = Modifier
                .fillMaxWidth()
                .padding(top = 16.dp)
        ) {
            Text(if (AppState.loading) "Kuting..." else "Davom etish")
        }
        TextButton(onClick = { showServer = !showServer }) { Text("Server manzili") }
        if (showServer) {
            OutlinedTextField(
                value = server,
                onValueChange = { server = it },
                label = { Text("Masalan: http://1.2.3.4:8000") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth()
            )
            Button(onClick = { AppState.saveServer(server) }, modifier = Modifier.padding(top = 8.dp)) {
                Text("Saqlash")
            }
        }
    }
}

@Composable
fun RegisterScreen(phone: String) {
    var first by remember { mutableStateOf("") }
    var last by remember { mutableStateOf("") }
    var username by remember { mutableStateOf("") }

    Column(Modifier.fillMaxSize()) {
        Header("Akkaunt ochish", "+$phone", onBack = { AppState.back() })
        Column(Modifier.padding(24.dp)) {
            OutlinedTextField(
                value = first, onValueChange = { first = it },
                label = { Text("Ism") }, singleLine = true, modifier = Modifier.fillMaxWidth()
            )
            Spacer(Modifier.height(12.dp))
            OutlinedTextField(
                value = last, onValueChange = { last = it },
                label = { Text("Familya") }, singleLine = true, modifier = Modifier.fillMaxWidth()
            )
            Spacer(Modifier.height(12.dp))
            OutlinedTextField(
                value = username,
                onValueChange = { v ->
                    username = v.lowercase().filter { c -> (c in 'a'..'z') || (c in '0'..'9') || c == '_' }
                },
                label = { Text("Username") },
                prefix = { Text("@") },
                supportingText = { Text("4-20 ta: a-z, 0-9, _") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth()
            )
            ErrorText()
            Button(
                onClick = { AppState.register(phone, first.trim(), last.trim(), username) },
                enabled = !AppState.loading && first.isNotBlank() && last.isNotBlank() && username.length >= 4,
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 16.dp)
            ) {
                Text(if (AppState.loading) "Kuting..." else "Akkaunt ochish")
            }
        }
    }
}

// ---------------- Chatlar ro'yxati ----------------

@Composable
fun ChatsScreen() {
    Column(Modifier.fillMaxSize()) {
        Header(
            title = "Chatlar",
            subtitle = AppState.me?.let { "@" + it.username },
            actions = {
                TextButton(onClick = { AppState.openSearch() }) { Text("🔍", fontSize = 20.sp) }
                TextButton(onClick = { AppState.logout() }) {
                    Text("Chiqish", color = MaterialTheme.colorScheme.onPrimary)
                }
            }
        )
        if (AppState.chats.isEmpty()) {
            Box(Modifier.fillMaxSize().padding(32.dp), contentAlignment = Alignment.Center) {
                Text(
                    "Hali chat yo'q.\n🔍 tugmasi orqali username yoki ism bo'yicha odam toping.",
                    textAlign = TextAlign.Center
                )
            }
        } else {
            LazyColumn {
                items(AppState.chats, key = { it.user.id }) { ChatRow(it) }
            }
        }
    }
}

@Composable
fun ChatRow(c: Chat) {
    Row(
        Modifier
            .fillMaxWidth()
            .clickable { AppState.openConversation(c.user) }
            .padding(horizontal = 16.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Avatar(c.user.initial)
        Spacer(Modifier.width(12.dp))
        Column(Modifier.weight(1f)) {
            Text(c.user.fullName, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(
                (if (c.mine) "Siz: " else "") + c.lastText,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.6f)
            )
        }
        Spacer(Modifier.width(8.dp))
        Text(timeOf(c.ts), fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.6f))
    }
}

// ---------------- Qidirish ----------------

@Composable
fun SearchScreen() {
    var q by remember { mutableStateOf("") }
    LaunchedEffect(q) {
        delay(300)
        AppState.doSearch(q)
    }
    Column(Modifier.fillMaxSize()) {
        Header("Qidirish", onBack = { AppState.back() })
        OutlinedTextField(
            value = q,
            onValueChange = { q = it },
            placeholder = { Text("Username, ism yoki telefon raqam") },
            singleLine = true,
            modifier = Modifier
                .fillMaxWidth()
                .padding(12.dp)
        )
        if (q.isNotBlank() && AppState.results.isEmpty()) {
            Text("Hech narsa topilmadi", modifier = Modifier.padding(16.dp))
        }
        LazyColumn {
            items(AppState.results, key = { it.id }) { u ->
                Row(
                    Modifier
                        .fillMaxWidth()
                        .clickable { AppState.openConversation(u) }
                        .padding(horizontal = 16.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Avatar(u.initial)
                    Spacer(Modifier.width(12.dp))
                    Column {
                        Text(u.fullName, fontWeight = FontWeight.Bold)
                        Text("@" + u.username, color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.6f))
                    }
                }
            }
        }
    }
}

// ---------------- Suhbat ----------------

@Composable
fun ConversationScreen(user: User) {
    val me = AppState.me ?: return
    var text by remember { mutableStateOf("") }
    val listState = rememberLazyListState()
    val msgs = AppState.messages

    LaunchedEffect(msgs.size) {
        if (msgs.isNotEmpty()) listState.scrollToItem(msgs.size - 1)
    }

    Column(Modifier.fillMaxSize()) {
        Header(user.fullName, "@" + user.username, onBack = { AppState.back() })
        LazyColumn(
            modifier = Modifier
                .weight(1f)
                .fillMaxWidth(),
            state = listState,
            contentPadding = PaddingValues(8.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            items(msgs, key = { it.id }) { Bubble(it, it.from == me.id) }
        }
        val err = AppState.error
        if (err != null) {
            Text(err, color = MaterialTheme.colorScheme.error, modifier = Modifier.padding(horizontal = 12.dp))
        }
        Row(
            Modifier
                .fillMaxWidth()
                .padding(8.dp),
            verticalAlignment = Alignment.Bottom
        ) {
            OutlinedTextField(
                value = text,
                onValueChange = { text = it },
                placeholder = { Text("Xabar") },
                maxLines = 4,
                modifier = Modifier.weight(1f)
            )
            Spacer(Modifier.width(8.dp))
            Button(
                onClick = {
                    AppState.sendMessage(text)
                    text = ""
                },
                enabled = text.isNotBlank()
            ) { Text("➤") }
        }
    }
}

@Composable
fun Bubble(m: Msg, mine: Boolean) {
    val bg = if (mine) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surfaceVariant
    val fg = if (mine) MaterialTheme.colorScheme.onPrimaryContainer else MaterialTheme.colorScheme.onSurfaceVariant
    Row(
        Modifier.fillMaxWidth(),
        horizontalArrangement = if (mine) Arrangement.End else Arrangement.Start
    ) {
        Column(
            Modifier
                .widthIn(max = 290.dp)
                .clip(RoundedCornerShape(16.dp))
                .background(bg)
                .padding(horizontal = 12.dp, vertical = 8.dp)
        ) {
            Text(m.text, color = fg)
            Text(
                timeOf(m.ts),
                fontSize = 11.sp,
                color = fg.copy(alpha = 0.6f),
                modifier = Modifier.align(Alignment.End)
            )
        }
    }
}
