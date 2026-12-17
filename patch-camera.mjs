import {readFileSync,writeFileSync} from 'node:fs'
const configPath='node_modules/expo-camera/expo-module.config.json'
const config=JSON.parse(readFileSync(configPath,'utf8'))
delete config.android.publication
writeFileSync(configPath,JSON.stringify(config))
function patch(file,anchor,addition){
 const path='node_modules/expo-camera/android/src/main/java/expo/modules/camera/'+file+'.kt'
 const src=readFileSync(path,'utf8').replaceAll('\r','')
 if(src.includes(addition))return
 if(src.includes('nyangFrame')){
  const from=src.indexOf(file==='CameraViewModule'?'      AsyncFunction("nyangFrame")':'  private fun nyangFocus(')
  const to=src.indexOf(anchor,from)
  if(from<0||to<0)throw Error('카메라 소스 초기화 필요')
  writeFileSync(path,src.slice(0,from)+addition+'\n'+src.slice(to))
  return
 }
 if(!src.includes(anchor))throw Error(file+' API 변경')
 writeFileSync(path,src.replace(anchor,addition+'\n'+anchor))
}
patch('CameraViewModule','      AsyncFunction("takePicture")',`
      AsyncFunction("nyangFrame") { view: ExpoCameraView, legacy: Boolean, promise: Promise ->
        view.nyangFrame(legacy, promise)
      }
`)
patch('ExpoCameraView','  fun takePicture(options:',`
  private fun nyangFocus(b: android.graphics.Bitmap): Double {
    val small = android.graphics.Bitmap.createScaledBitmap(b, 352, 264, true)
    val p = IntArray(352 * 264)
    small.getPixels(p, 0, 352, 0, 0, 352, 264)
    if (small !== b) small.recycle()
    fun g(i: Int) = (p[i] ushr 8) and 255
    var score = 0.0
    for (y in 12..250) for (x in 12..338) {
      val i = y * 352 + x
      val d = 4*g(i) - g(i-1) - g(i+1) - g(i-352) - g(i+352)
      if (kotlin.math.abs(d) > 18) score += d*d
    }
    return score
  }

  fun nyangFrame(legacy: Boolean, promise: Promise) {
    scope.launch {
      try {
        val tick = android.os.SystemClock.elapsedRealtime()
        val first = checkNotNull(previewView.bitmap)
        require(first.width >= 720 && kotlin.math.abs(first.width * 3 - first.height * 4) <= 12)
        val startScore = if (legacy) null else kotlinx.coroutines.withContext(Dispatchers.Default) { nyangFocus(first) }
        val spent = android.os.SystemClock.elapsedRealtime() - tick
        kotlinx.coroutines.delay(if (legacy) 36L else maxOf(0L,36L-spent))
        val second = checkNotNull(previewView.bitmap)
        val encoded = kotlinx.coroutines.withContext(Dispatchers.Default) {
          try {
            val a = startScore ?: nyangFocus(first)
            val b = nyangFocus(second)
            require(maxOf(a,b) > 0.0)
            val best = if (a > b && (legacy || a < b * 1.8)) first else second
            // 업로드를 가볍게 하려고 768x576으로 줄인다. 실기기 사진 20장은 512px 저해상도에서도 모두 맞혔다.
            val out = if (best.width > 768) android.graphics.Bitmap.createScaledBitmap(best, 768, 576, true) else best
            val bytes = java.io.ByteArrayOutputStream()
            try { check(out.compress(android.graphics.Bitmap.CompressFormat.JPEG, 82, bytes)) } finally { if (out !== best) out.recycle() }
            android.util.Base64.encodeToString(bytes.toByteArray(), android.util.Base64.NO_WRAP)
          } finally {
            first.recycle()
            second.recycle()
          }
        }
        promise.resolve(encoded)
      } catch (e: Exception) {
        promise.reject("E_NYANG_FRAME", "Frame unavailable", e)
      }
    }
  }
`)
