package uz.mymessenger

import org.json.JSONObject

data class User(
    val id: Int,
    val phone: String,
    val firstName: String,
    val lastName: String,
    val username: String,
    val token: String = ""
) {
    val fullName: String get() = "$firstName $lastName".trim()
    val initial: String get() = fullName.firstOrNull()?.uppercase() ?: "?"
}

data class Msg(val id: Int, val from: Int, val to: Int, val text: String, val ts: Long)

data class Chat(val user: User, val lastText: String, val ts: Long, val mine: Boolean)

fun JSONObject.toUser() = User(
    id = getInt("id"),
    phone = optString("phone"),
    firstName = optString("first_name"),
    lastName = optString("last_name"),
    username = optString("username"),
    token = optString("token")
)

fun User.toJson(): JSONObject = JSONObject()
    .put("id", id)
    .put("phone", phone)
    .put("first_name", firstName)
    .put("last_name", lastName)
    .put("username", username)
    .put("token", token)

fun JSONObject.toMsg() = Msg(
    id = getInt("id"),
    from = getInt("sender_id"),
    to = getInt("receiver_id"),
    text = getString("text"),
    ts = getLong("ts")
)
