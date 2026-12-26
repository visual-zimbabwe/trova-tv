package kkadogo.findstreamer.com

import android.content.ActivityNotFoundException
import android.content.ComponentName
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Parcelable
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

class TorrentStreamerModule(reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    override fun getName(): String = "TorrentStreamerModule"

    @ReactMethod
    fun startService(title: String?, promise: Promise) {
        try {
            val context = reactApplicationContext
            val intent = Intent(context, TorrentStreamerService::class.java).apply {
                action = TorrentStreamerService.ACTION_START
                if (!title.isNullOrBlank()) {
                    putExtra(TorrentStreamerService.EXTRA_TITLE, title)
                }
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                ContextCompat.startForegroundService(context, intent)
            } else {
                context.startService(intent)
            }
            promise.resolve(true)
        } catch (e: Throwable) {
            promise.reject("START_SERVICE_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun stopService(promise: Promise) {
        try {
            val context = reactApplicationContext
            val intent = Intent(context, TorrentStreamerService::class.java).apply {
                action = TorrentStreamerService.ACTION_STOP
            }
            context.startService(intent)
            promise.resolve(true)
        } catch (e: Throwable) {
            promise.reject("STOP_SERVICE_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun isServiceRunning(promise: Promise) {
        promise.resolve(TorrentStreamerService.isRunning)
    }

    @ReactMethod
    fun launchPlayer(streamUrl: String, title: String?, subtitleUri: String?, promise: Promise) {
        val context = reactApplicationContext.currentActivity ?: reactApplicationContext
        // Always launch mpv-android directly first (no app chooser)
        val mpvIntent = Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(Uri.parse(streamUrl), "video/*")
            component = ComponentName("is.xyz.mpv", "is.xyz.mpv.MPVActivity")
            flags = Intent.FLAG_ACTIVITY_NEW_TASK
            putExtra("secure_uri", true)
            if (!title.isNullOrBlank()) {
                putExtra("title", title)
            }
            if (!subtitleUri.isNullOrBlank()) {
                val subUri = Uri.parse(subtitleUri)
                val subArray = arrayOf<Parcelable>(subUri)
                putExtra("subs", subArray)
                putExtra("subs.enable", subArray)
                putExtra("subtitles_location", subtitleUri)
            }
        }

        try {
            context.startActivity(mpvIntent)
            promise.resolve(true)
        } catch (_: ActivityNotFoundException) {
            // Fall back to built-in TrovaPlayerActivity only if is.xyz.mpv is not installed
            try {
                val tvPlayerIntent = Intent(context, TrovaPlayerActivity::class.java).apply {
                    data = Uri.parse(streamUrl)
                    putExtra("streamUrl", streamUrl)
                    putExtra("title", title ?: "Trova TV Stream")
                    if (!subtitleUri.isNullOrBlank()) {
                        putExtra("subtitleUri", subtitleUri)
                    }
                    if (reactApplicationContext.currentActivity == null) {
                        flags = Intent.FLAG_ACTIVITY_NEW_TASK
                    }
                }
                context.startActivity(tvPlayerIntent)
                promise.resolve(true)
            } catch (fallbackErr: Throwable) {
                promise.reject("LAUNCH_PLAYER_ERROR", fallbackErr.message, fallbackErr)
            }
        } catch (e: Throwable) {
            promise.reject("LAUNCH_PLAYER_ERROR", e.message, e)
        }
    }
}
