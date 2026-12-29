package com.xhln.host

import android.content.Context
import java.security.SecureRandom

object TokenStore {
    private const val PREFS_NAME = "xhln_host_prefs"
    private const val KEY_TOKEN = "pairing_token"
    private const val KEY_PORT = "server_port"
    const val DEFAULT_PORT = 38471

    fun getOrCreateToken(context: Context): String {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val existing = prefs.getString(KEY_TOKEN, null)
        if (!existing.isNullOrBlank()) return existing
        val generated = generateToken()
        prefs.edit().putString(KEY_TOKEN, generated).apply()
        return generated
    }

    fun regenerateToken(context: Context): String {
        val generated = generateToken()
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_TOKEN, generated)
            .apply()
        return generated
    }

    fun getPort(context: Context): Int {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val port = prefs.getInt(KEY_PORT, DEFAULT_PORT)
        return if (port in 1..65535) port else DEFAULT_PORT
    }

    fun setPort(context: Context, port: Int) {
        val safe = if (port in 1..65535) port else DEFAULT_PORT
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putInt(KEY_PORT, safe)
            .apply()
    }

    private fun generateToken(): String {
        val bytes = ByteArray(16)
        SecureRandom().nextBytes(bytes)
        return bytes.joinToString("") { "%02x".format(it) }
    }
}
