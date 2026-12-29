package com.xhln.host

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.widget.Button
import android.widget.EditText
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat

/**
 * Minimal control panel for the XHLN Companion Server.
 * Intentionally has NO preview canvas — all visual preview happens inside the editor (`xhln/`).
 */
class MainActivity : AppCompatActivity() {
    private lateinit var tvStatus: TextView
    private lateinit var tvEndpoint: TextView
    private lateinit var etPort: EditText
    private lateinit var btnToggle: Button
    private lateinit var tvToken: TextView
    private lateinit var btnCopy: Button
    private lateinit var btnRegen: Button
    private lateinit var tvStats: TextView
    private lateinit var tvLastError: TextView

    private val uiHandler = Handler(Looper.getMainLooper())
    private val refreshRunnable = object : Runnable {
        override fun run() {
            updateUi()
            uiHandler.postDelayed(this, 800L)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        tvStatus = findViewById(R.id.tvStatus)
        tvEndpoint = findViewById(R.id.tvEndpoint)
        etPort = findViewById(R.id.etPort)
        btnToggle = findViewById(R.id.btnToggleServer)
        tvToken = findViewById(R.id.tvToken)
        btnCopy = findViewById(R.id.btnCopyToken)
        btnRegen = findViewById(R.id.btnRegenerateToken)
        tvStats = findViewById(R.id.tvStats)
        tvLastError = findViewById(R.id.tvLastError)

        etPort.setText(TokenStore.getPort(this).toString())
        tvToken.text = TokenStore.getOrCreateToken(this)

        btnToggle.setOnClickListener {
            if (ServerService.isRunning) {
                val stopIntent = Intent(this, ServerService::class.java).apply {
                    action = ServerService.ACTION_STOP
                }
                startService(stopIntent)
            } else {
                val port = etPort.text.toString().toIntOrNull()?.takeIf { it in 1..65535 }
                    ?: TokenStore.DEFAULT_PORT
                TokenStore.setPort(this, port)
                val startIntent = Intent(this, ServerService::class.java).apply {
                    action = ServerService.ACTION_START
                    putExtra(ServerService.EXTRA_PORT, port)
                }
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    startForegroundService(startIntent)
                } else {
                    startService(startIntent)
                }
            }
            uiHandler.postDelayed({ updateUi() }, 250L)
        }

        btnCopy.setOnClickListener {
            val token = TokenStore.getOrCreateToken(this)
            val clipboard = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
            clipboard.setPrimaryClip(ClipData.newPlainText("XHLN Token", token))
            Toast.makeText(this, "Token copied", Toast.LENGTH_SHORT).show()
        }

        btnRegen.setOnClickListener {
            val next = TokenStore.regenerateToken(this)
            tvToken.text = next
            Toast.makeText(this, "New token generated", Toast.LENGTH_SHORT).show()
        }

        updateUi()
    }

    override fun onResume() {
        super.onResume()
        uiHandler.post(refreshRunnable)
    }

    override fun onPause() {
        uiHandler.removeCallbacks(refreshRunnable)
        super.onPause()
    }

    private fun updateUi() {
        val running = ServerService.isRunning
        val port = if (running) ServerService.activePort else TokenStore.getPort(this)
        tvStatus.text = if (running) "Status: ${getString(R.string.status_running)}" else "Status: ${getString(R.string.status_stopped)}"
        tvStatus.setTextColor(ContextCompat.getColor(this, if (running) R.color.status_green else R.color.status_red))
        tvEndpoint.text = "http://127.0.0.1:$port"
        btnToggle.text = if (running) getString(R.string.btn_stop) else getString(R.string.btn_start)
        tvStats.text = "Renders: ${ServerService.totalRenders} | Last: ${ServerService.lastRenderMs} ms"
        tvLastError.text = ServerService.lastError?.takeIf { it.isNotBlank() } ?: "No errors"
    }
}
