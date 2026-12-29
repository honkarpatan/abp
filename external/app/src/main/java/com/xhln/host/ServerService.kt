package com.xhln.host

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Intent
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat

class ServerService : Service() {
    companion object {
        const val ACTION_START = "com.xhln.host.START"
        const val ACTION_STOP = "com.xhln.host.STOP"
        const val EXTRA_PORT = "port"
        private const val CHANNEL_ID = "xhln_host_channel"
        private const val NOTIF_ID = 1001

        @Volatile var isRunning: Boolean = false
        @Volatile var activePort: Int = TokenStore.DEFAULT_PORT
        @Volatile var totalRenders: Long = 0
        @Volatile var lastRenderMs: Long = 0
        @Volatile var lastError: String? = null
    }

    private var server: XhlnHttpServer? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP -> {
                stopServer()
                stopForeground(STOP_FOREGROUND_REMOVE)
                stopSelf()
                return START_NOT_STICKY
            }
            else -> {
                val port = intent?.getIntExtra(EXTRA_PORT, TokenStore.getPort(this))
                    ?: TokenStore.getPort(this)
                startForeground(NOTIF_ID, buildNotification(port))
                startServer(port)
            }
        }
        return START_STICKY
    }

    private fun startServer(port: Int) {
        stopServer()
        try {
            val s = XhlnHttpServer(
                context = applicationContext,
                port = port,
                tokenProvider = { TokenStore.getOrCreateToken(applicationContext) },
                onStatsUpdate = { renders, lastMs, err ->
                    totalRenders = renders
                    lastRenderMs = lastMs
                    lastError = err
                }
            )
            s.start()
            server = s
            activePort = port
            isRunning = true
            lastError = null
        } catch (t: Throwable) {
            isRunning = false
            lastError = t.message ?: t.javaClass.simpleName
        }
    }

    private fun stopServer() {
        try {
            server?.stop()
        } catch (_: Throwable) {
        }
        server = null
        isRunning = false
    }

    private fun buildNotification(port: Int): Notification {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val mgr = getSystemService(NotificationManager::class.java)
            val channel = NotificationChannel(
                CHANNEL_ID,
                getString(R.string.notif_channel_name),
                NotificationManager.IMPORTANCE_LOW
            )
            mgr?.createNotificationChannel(channel)
        }
        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("XHLN Native Server Running")
            .setContentText("Listening on 127.0.0.1:$port")
            .setSmallIcon(android.R.drawable.ic_menu_manage)
            .setOngoing(true)
            .build()
    }

    override fun onDestroy() {
        stopServer()
        super.onDestroy()
    }
}
