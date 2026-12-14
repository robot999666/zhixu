const { withMainActivity } = require('expo/config-plugins');

// Apply IME insets once to the activity content, even in edge-to-edge windows.
// A resized decor may already account for some or all of the keyboard.
const install = `
    val content = findViewById<android.view.View>(android.R.id.content)
    val position = IntArray(2)
    fun fitKeyboard(insets: androidx.core.view.WindowInsetsCompat) {
      if (content.height == 0) return
      val ime = insets.getInsets(androidx.core.view.WindowInsetsCompat.Type.ime()).bottom
      content.getLocationInWindow(position)
      val alreadyResized = (window.decorView.height - position[1] - content.height).coerceAtLeast(0)
      val bottom = (ime - alreadyResized).coerceAtLeast(0)
      if (content.paddingBottom != bottom) content.setPadding(0, 0, 0, bottom)
    }
    androidx.core.view.ViewCompat.setOnApplyWindowInsetsListener(content) { _, insets ->
      fitKeyboard(insets)
      insets
    }
    content.addOnLayoutChangeListener { _, _, _, _, _, _, _, _, _ ->
      androidx.core.view.ViewCompat.getRootWindowInsets(content)?.let { fitKeyboard(it) }
    }
    androidx.core.view.ViewCompat.setWindowInsetsAnimationCallback(content,
      object : androidx.core.view.WindowInsetsAnimationCompat.Callback(DISPATCH_MODE_CONTINUE_ON_SUBTREE) {
        override fun onProgress(insets: androidx.core.view.WindowInsetsCompat,
          runningAnimations: MutableList<androidx.core.view.WindowInsetsAnimationCompat>
        ): androidx.core.view.WindowInsetsCompat {
          fitKeyboard(insets)
          return insets
        }
      })
    androidx.core.view.ViewCompat.requestApplyInsets(content)
`;
module.exports = config => withMainActivity(config, project => {
  const source = project.modResults.contents;
  const anchor = 'super.onCreate(null)';
  if (!source.includes(anchor)) throw Error('Unexpected MainActivity template');
  if (!source.includes('fun fitKeyboard(')) project.modResults.contents = source.replace(anchor, anchor + install);
  return project;
});
