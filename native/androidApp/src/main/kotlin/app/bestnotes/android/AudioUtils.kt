package app.bestnotes.android

import android.content.Context
import android.media.MediaPlayer
import android.media.MediaRecorder
import android.os.Build
import app.bestnotes.shared.model.AudioRecording
import java.io.File
import java.util.Base64

/** Native class recording with MediaRecorder; output is stored as an m4a data URL. */
class Recorder(private val context: Context) {
    private var recorder: MediaRecorder? = null
    private var file: File? = null
    private var startedAt = 0L

    val isRecording: Boolean get() = recorder != null

    fun start(): Boolean = runCatching {
        val f = File(context.cacheDir, "rec-${System.currentTimeMillis()}.m4a")
        val r = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) MediaRecorder(context) else {
            @Suppress("DEPRECATION")
            MediaRecorder()
        }
        r.setAudioSource(MediaRecorder.AudioSource.MIC)
        r.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
        r.setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
        r.setAudioEncodingBitRate(64_000)
        r.setAudioSamplingRate(44_100)
        r.setOutputFile(f.absolutePath)
        r.prepare()
        r.start()
        file = f
        recorder = r
        startedAt = System.currentTimeMillis()
        true
    }.getOrElse { false }

    fun stop(): Pair<String, Double>? {
        val r = recorder ?: return null
        val f = file
        val elapsed = ((System.currentTimeMillis() - startedAt) / 1000.0).coerceAtLeast(0.0)
        runCatching { r.stop() }
        runCatching { r.release() }
        recorder = null
        file = null
        if (f == null || !f.exists()) return null
        val bytes = runCatching { f.readBytes() }.getOrNull()
        runCatching { f.delete() }
        if (bytes == null || bytes.isEmpty()) return null
        val dataUrl = "data:audio/mp4;base64," + Base64.getEncoder().encodeToString(bytes)
        return dataUrl to elapsed
    }

    fun cancel() {
        runCatching { recorder?.stop() }
        runCatching { recorder?.release() }
        recorder = null
        file?.let { runCatching { it.delete() } }
        file = null
    }
}

object AudioPlayer {
    private var player: MediaPlayer? = null
    private var currentId: String? = null

    fun playingId(): String? = currentId

    fun stop() {
        runCatching { player?.stop() }
        runCatching { player?.release() }
        player = null
        currentId = null
    }

    fun toggle(context: Context, rec: AudioRecording): Boolean {
        if (currentId == rec.id) {
            stop()
            return false
        }
        stop()
        val bytes = MediaUtils.decodeDataUrl(rec.dataUrl) ?: return false
        val file = File(context.cacheDir, "play-${rec.id}.m4a")
        return runCatching {
            file.writeBytes(bytes)
            val p = MediaPlayer()
            p.setDataSource(file.absolutePath)
            p.setOnCompletionListener { stop() }
            p.prepare()
            p.start()
            player = p
            currentId = rec.id
            true
        }.getOrElse { false }
    }
}
