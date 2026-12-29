package com.xhln.host

import android.content.Context
import android.content.res.ColorStateList
import android.graphics.Color
import android.graphics.Typeface
import android.os.Build
import android.text.TextUtils
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.Button
import android.widget.CheckBox
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.GridLayout
import android.widget.HorizontalScrollView
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.RelativeLayout
import android.widget.ScrollView
import android.widget.SeekBar
import android.widget.Space
import android.widget.Switch
import android.widget.TextView
import androidx.cardview.widget.CardView
import androidx.constraintlayout.widget.Barrier
import androidx.constraintlayout.widget.ConstraintLayout
import androidx.constraintlayout.widget.Guideline
import androidx.core.widget.NestedScrollView
import androidx.core.widget.TextViewCompat
import androidx.recyclerview.widget.RecyclerView
import com.google.android.material.button.MaterialButton
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.roundToInt

data class NodeMeta(
    val nodeId: String,
    val androidId: String?,
    val type: String
)

data class InflateResult(
    val rootView: View,
    val nodeMetaMap: Map<View, NodeMeta>,
    val diagnostics: List<JSONObject>
)

/**
 * Inflates a resolved JSON tree sent by `xhln` directly into REAL Android Views,
 * wires parent-specific LayoutParams (including ConstraintLayout chains/weights/bias/ratios/min/max/percent/barriers/guidelines),
 * and lets the native Android framework perform exact measure() and layout().
 */
class NativeViewInflator(
    private val context: Context,
    private val drawableFactory: DrawableFactory
) {
    fun inflate(
        rootJson: JSONObject,
        drawablesMap: JSONObject?,
        density: Float,
        fontScale: Float
    ): InflateResult {
        val idMap = mutableMapOf<String, Int>()
        val nodeMetaMap = mutableMapOf<View, NodeMeta>()
        val diagnostics = mutableListOf<JSONObject>()

        // Pre-assign stable Android view IDs so forward constraint/relative references resolve cleanly
        fun assignIds(node: JSONObject) {
            val androidId = node.optString("androidId", "").takeIf { it.isNotBlank() && it != "null" }
            if (androidId != null && !idMap.containsKey(androidId)) {
                idMap[androidId] = View.generateViewId()
            }
            val children = node.optJSONArray("children")
            if (children != null) {
                for (i in 0 until children.length()) {
                    children.optJSONObject(i)?.let { assignIds(it) }
                }
            }
        }
        assignIds(rootJson)

        fun buildNode(node: JSONObject, parent: ViewGroup?): View {
            val nodeId = node.optString("nodeId", "")
            val androidId = node.optString("androidId", "").takeIf { it.isNotBlank() && it != "null" }
            val rawType = node.optString("type", "View")
            val shortType = rawType.substringAfterLast('.')
            val attrs = node.optJSONObject("attributes") ?: JSONObject()
            val constraints = node.optJSONObject("constraints")
            val relativeRules = node.optJSONObject("relativeRules")

            val view = createViewByType(rawType, shortType, attrs, diagnostics)
            if (androidId != null) {
                idMap[androidId]?.let { view.id = it }
            }
            nodeMetaMap[view] = NodeMeta(nodeId, androidId, rawType)

            applyCommonAttributes(view, attrs, drawablesMap, density, fontScale)
            applyWidgetAttributes(view, shortType, attrs, drawablesMap, density, fontScale)

            // Assign parent-specific LayoutParams
            view.layoutParams = buildLayoutParams(parent, attrs, constraints, relativeRules, idMap, density, fontScale)

            // Inflate children recursively
            if (view is ViewGroup) {
                val children = node.optJSONArray("children")
                if (children != null) {
                    for (i in 0 until children.length()) {
                        val childJson = children.optJSONObject(i) ?: continue
                        val childView = buildNode(childJson, view)
                        view.addView(childView)
                    }
                }
            }

            // Barrier / helper referenced IDs must be resolved after IDs exist
            if (view is Barrier && constraints != null) {
                val dir = constraints.optString("barrierDirection", "start")
                view.type = when (dir) {
                    "left" -> Barrier.LEFT
                    "right" -> Barrier.RIGHT
                    "top" -> Barrier.TOP
                    "bottom" -> Barrier.BOTTOM
                    "end" -> Barrier.END
                    else -> Barrier.START
                }
                val marginRaw = constraints.optString("barrierMargin", "")
                if (marginRaw.isNotBlank()) {
                    view.margin = DrawableFactory.parseDimenPx(marginRaw, density, fontScale).roundToInt()
                }
                val refs = constraints.optString("constraint_referenced_ids", "")
                    .split(',')
                    .map { it.trim() }
                    .mapNotNull { idMap[it] }
                    .toIntArray()
                view.referencedIds = refs
                if (constraints.has("barrierAllowsGoneWidgets")) {
                    view.setAllowsGoneWidget(constraints.optString("barrierAllowsGoneWidgets") == "true")
                }
            }

            if (view is Guideline && constraints != null) {
                val lp = view.layoutParams as? ConstraintLayout.LayoutParams
                if (lp != null) {
                    val orient = attrs.optString("orientation", "vertical")
                    lp.orientation = if (orient == "horizontal") {
                        ConstraintLayout.LayoutParams.HORIZONTAL
                    } else {
                        ConstraintLayout.LayoutParams.VERTICAL
                    }
                    constraints.optString("layout_constraintGuide_begin", "").takeIf { it.isNotBlank() }?.let {
                        lp.guideBegin = DrawableFactory.parseDimenPx(it, density, fontScale).roundToInt()
                    }
                    constraints.optString("layout_constraintGuide_end", "").takeIf { it.isNotBlank() }?.let {
                        lp.guideEnd = DrawableFactory.parseDimenPx(it, density, fontScale).roundToInt()
                    }
                    constraints.optString("layout_constraintGuide_percent", "").takeIf { it.isNotBlank() }?.let {
                        it.toFloatOrNull()?.let { pct -> lp.guidePercent = pct }
                    }
                    view.layoutParams = lp
                }
            }

            return view
        }

        val rootView = buildNode(rootJson, null)
        return InflateResult(rootView, nodeMetaMap, diagnostics)
    }

    private fun createViewByType(
        rawType: String,
        shortType: String,
        attrs: JSONObject,
        diagnostics: MutableList<JSONObject>
    ): View {
        return when (shortType) {
            "ConstraintLayout", "MotionLayout" -> ConstraintLayout(context)
            "LinearLayout" -> LinearLayout(context)
            "FrameLayout", "CoordinatorLayout", "AppBarLayout", "CollapsingToolbarLayout", "DrawerLayout" -> FrameLayout(context)
            "RelativeLayout" -> RelativeLayout(context)
            "GridLayout" -> GridLayout(context)
            "ScrollView" -> ScrollView(context)
            "HorizontalScrollView" -> HorizontalScrollView(context)
            "NestedScrollView" -> NestedScrollView(context)
            "CardView", "MaterialCardView" -> CardView(context)
            "RecyclerView" -> RecyclerView(context)
            "TextView", "AppCompatTextView", "MaterialTextView" -> TextView(context)
            "MaterialButton" -> MaterialButton(context)
            "Button", "AppCompatButton" -> Button(context)
            "EditText", "AppCompatEditText", "TextInputEditText" -> EditText(context)
            "ImageView", "AppCompatImageView", "ImageButton" -> ImageView(context)
            "CheckBox", "AppCompatCheckBox", "MaterialCheckBox" -> CheckBox(context)
            "Switch", "SwitchCompat", "MaterialSwitch" -> Switch(context)
            "ProgressBar" -> {
                val styleAttr = attrs.optString("style", "")
                if (styleAttr.contains("Horizontal", ignoreCase = true)) {
                    ProgressBar(context, null, android.R.attr.progressBarStyleHorizontal)
                } else {
                    ProgressBar(context)
                }
            }
            "SeekBar", "AppCompatSeekBar" -> SeekBar(context)
            "Space" -> Space(context)
            "Guideline" -> Guideline(context)
            "Barrier" -> Barrier(context)
            "View" -> View(context)
            else -> {
                diagnostics.add(JSONObject().apply {
                    put("level", "warning")
                    put("tag", "NativeViewInflator")
                    put("message", "Fallback FrameLayout for unsupported widget: $rawType")
                })
                FrameLayout(context)
            }
        }
    }

    private fun applyCommonAttributes(
        view: View,
        attrs: JSONObject,
        drawablesMap: JSONObject?,
        density: Float,
        fontScale: Float
    ) {
        // Visibility
        view.visibility = when (attrs.optString("visibility", "visible")) {
            "invisible" -> View.INVISIBLE
            "gone" -> View.GONE
            else -> View.VISIBLE
        }

        // Background (drawable descriptor OR hex color)
        val bg = attrs.optString("background", "")
        if (bg.isNotBlank()) {
            drawableFactory.resolve(bg, drawablesMap, density)?.let { view.background = it }
        }

        val bgTint = attrs.optString("backgroundTint", "")
        if (bgTint.isNotBlank()) {
            DrawableFactory.parseColorSafe(bgTint)?.let {
                view.backgroundTintList = ColorStateList.valueOf(it)
            }
        }

        // Padding (supports shorthand, Horizontal/Vertical, Start/End/Left/Right/Top/Bottom)
        val pAll = parseOptionalPx(attrs, "padding", density, fontScale) ?: 0
        val pH = parseOptionalPx(attrs, "paddingHorizontal", density, fontScale)
        val pV = parseOptionalPx(attrs, "paddingVertical", density, fontScale)
        val pStart = parseOptionalPx(attrs, "paddingStart", density, fontScale)
            ?: parseOptionalPx(attrs, "paddingLeft", density, fontScale)
            ?: pH ?: pAll
        val pEnd = parseOptionalPx(attrs, "paddingEnd", density, fontScale)
            ?: parseOptionalPx(attrs, "paddingRight", density, fontScale)
            ?: pH ?: pAll
        val pTop = parseOptionalPx(attrs, "paddingTop", density, fontScale) ?: pV ?: pAll
        val pBottom = parseOptionalPx(attrs, "paddingBottom", density, fontScale) ?: pV ?: pAll
        view.setPaddingRelative(pStart, pTop, pEnd, pBottom)

        // Min dimensions
        parseOptionalPx(attrs, "minWidth", density, fontScale)?.let { view.minimumWidth = it }
        parseOptionalPx(attrs, "minHeight", density, fontScale)?.let { view.minimumHeight = it }

        // Transforms & alpha/elevation
        attrs.optString("alpha", "").toFloatOrNull()?.let { view.alpha = it }
        attrs.optString("rotation", "").toFloatOrNull()?.let { view.rotation = it }
        attrs.optString("scaleX", "").toFloatOrNull()?.let { view.scaleX = it }
        attrs.optString("scaleY", "").toFloatOrNull()?.let { view.scaleY = it }
        parseOptionalPx(attrs, "translationX", density, fontScale)?.let { view.translationX = it.toFloat() }
        parseOptionalPx(attrs, "translationY", density, fontScale)?.let { view.translationY = it.toFloat() }
        parseOptionalPx(attrs, "elevation", density, fontScale)?.let { view.elevation = it.toFloat() }

        if (attrs.has("clipChildren") && view is ViewGroup) {
            view.clipChildren = attrs.optString("clipChildren") != "false"
        }
        if (attrs.has("clipToPadding") && view is ViewGroup) {
            view.clipToPadding = attrs.optString("clipToPadding") != "false"
        }
    }

    private fun applyWidgetAttributes(
        view: View,
        shortType: String,
        attrs: JSONObject,
        drawablesMap: JSONObject?,
        density: Float,
        fontScale: Float
    ) {
        if (view is LinearLayout) {
            view.orientation = if (attrs.optString("orientation", "horizontal") == "vertical") {
                LinearLayout.VERTICAL
            } else {
                LinearLayout.HORIZONTAL
            }
            val g = attrs.optString("gravity", "")
            if (g.isNotBlank()) view.gravity = parseGravity(g)
            attrs.optString("weightSum", "").toFloatOrNull()?.let { view.weightSum = it }
        }

        if (view is GridLayout) {
            attrs.optString("columnCount", "").toIntOrNull()?.let { if (it > 0) view.columnCount = it }
            attrs.optString("rowCount", "").toIntOrNull()?.let { if (it > 0) view.rowCount = it }
            view.orientation = if (attrs.optString("orientation", "horizontal") == "vertical") {
                GridLayout.VERTICAL
            } else {
                GridLayout.HORIZONTAL
            }
        }

        if (view is CardView) {
            parseOptionalPx(attrs, "cardCornerRadius", density, fontScale)?.let { view.radius = it.toFloat() }
            parseOptionalPx(attrs, "cardElevation", density, fontScale)?.let { view.cardElevation = it.toFloat() }
            attrs.optString("cardBackgroundColor", "").takeIf { it.isNotBlank() }?.let {
                DrawableFactory.parseColorSafe(it)?.let { color -> view.setCardBackgroundColor(color) }
            }
        }

        if (view is TextView) {
            if (attrs.has("text")) view.text = attrs.optString("text", "")
            if (attrs.has("hint")) view.hint = attrs.optString("hint", "")

            val textColor = attrs.optString("textColor", "")
            if (textColor.isNotBlank()) {
                DrawableFactory.parseColorSafe(textColor)?.let { view.setTextColor(it) }
            }
            val hintColor = attrs.optString("textColorHint", "")
            if (hintColor.isNotBlank()) {
                DrawableFactory.parseColorSafe(hintColor)?.let { view.setHintTextColor(it) }
            }

            val textSize = attrs.optString("textSize", "")
            if (textSize.isNotBlank()) {
                val px = DrawableFactory.parseDimenPx(textSize, density, fontScale)
                if (px > 0f) view.setTextSize(TypedValue.COMPLEX_UNIT_PX, px)
            }

            val styleStr = attrs.optString("textStyle", "")
            val familyStr = attrs.optString("fontFamily", "").ifBlank { attrs.optString("typeface", "") }
            val tfStyle = when {
                styleStr.contains("bold") && styleStr.contains("italic") -> Typeface.BOLD_ITALIC
                styleStr.contains("bold") -> Typeface.BOLD
                styleStr.contains("italic") -> Typeface.ITALIC
                else -> Typeface.NORMAL
            }
            val baseTf = when (familyStr.lowercase()) {
                "monospace", "mono" -> Typeface.MONOSPACE
                "serif" -> Typeface.SERIF
                "sans-serif-medium" -> Typeface.create("sans-serif-medium", tfStyle)
                "sans-serif-light" -> Typeface.create("sans-serif-light", tfStyle)
                else -> Typeface.SANS_SERIF
            }
            view.setTypeface(baseTf, tfStyle)

            val gravity = attrs.optString("gravity", "")
            if (gravity.isNotBlank()) view.gravity = parseGravity(gravity)

            if (attrs.optString("textAllCaps") == "true") view.isAllCaps = true
            if (attrs.optString("singleLine") == "true") view.isSingleLine = true
            attrs.optString("maxLines", "").toIntOrNull()?.let { view.maxLines = it }
            attrs.optString("lines", "").toIntOrNull()?.let { view.setLines(it) }

            when (attrs.optString("ellipsize", "")) {
                "start" -> view.ellipsize = TextUtils.TruncateAt.START
                "middle" -> view.ellipsize = TextUtils.TruncateAt.MIDDLE
                "end" -> view.ellipsize = TextUtils.TruncateAt.END
                "marquee" -> view.ellipsize = TextUtils.TruncateAt.MARQUEE
            }

            val lsExtra = DrawableFactory.parseDimenPx(attrs.optString("lineSpacingExtra", "0dp"), density, fontScale)
            val lsMult = attrs.optString("lineSpacingMultiplier", "1").toFloatOrNull() ?: 1f
            if (lsExtra != 0f || lsMult != 1f) {
                view.setLineSpacing(lsExtra, lsMult)
            }
            attrs.optString("letterSpacing", "").toFloatOrNull()?.let { view.letterSpacing = it }

            // AutoSize support (native Android!)
            val autoType = attrs.optString("autoSizeTextType", "")
            if (autoType == "uniform") {
                val minPx = parseOptionalPx(attrs, "autoSizeMinTextSize", density, fontScale)
                    ?: (12f * density * fontScale).roundToInt()
                val maxPx = parseOptionalPx(attrs, "autoSizeMaxTextSize", density, fontScale)
                    ?: (112f * density * fontScale).roundToInt()
                val stepPx = (parseOptionalPx(attrs, "autoSizeStepGranularity", density, fontScale)
                    ?: (1f * density * fontScale).roundToInt()).coerceAtLeast(1)
                TextViewCompat.setAutoSizeTextTypeUniformWithConfiguration(
                    view,
                    minPx.coerceAtLeast(1),
                    maxPx.coerceAtLeast(minPx + 1),
                    stepPx,
                    TypedValue.COMPLEX_UNIT_PX
                )
            }

            if (view is MaterialButton) {
                parseOptionalPx(attrs, "cornerRadius", density, fontScale)?.let { view.cornerRadius = it }
            }
            if (view is CheckBox || view is Switch) {
                if (attrs.has("checked")) {
                    val checked = attrs.optString("checked") == "true"
                    if (view is CheckBox) view.isChecked = checked
                    if (view is Switch) view.isChecked = checked
                }
            }
            // Note: maxWidth on TextView
            parseOptionalPx(attrs, "maxWidth", density, fontScale)?.let { view.maxWidth = it }
            parseOptionalPx(attrs, "maxHeight", density, fontScale)?.let { view.maxHeight = it }
        }

        if (view is ImageView) {
            val src = attrs.optString("src", "").ifBlank { attrs.optString("srcCompat", "") }
            if (src.isNotBlank()) {
                drawableFactory.resolve(src, drawablesMap, density)?.let { view.setImageDrawable(it) }
            }
            val scaleType = attrs.optString("scaleType", "")
            if (scaleType.isNotBlank()) {
                view.scaleType = when (scaleType) {
                    "center" -> ImageView.ScaleType.CENTER
                    "centerCrop" -> ImageView.ScaleType.CENTER_CROP
                    "centerInside" -> ImageView.ScaleType.CENTER_INSIDE
                    "fitStart" -> ImageView.ScaleType.FIT_START
                    "fitEnd" -> ImageView.ScaleType.FIT_END
                    "fitXY" -> ImageView.ScaleType.FIT_XY
                    "matrix" -> ImageView.ScaleType.MATRIX
                    else -> ImageView.ScaleType.FIT_CENTER
                }
            }
            val tint = attrs.optString("tint", "")
            if (tint.isNotBlank()) {
                DrawableFactory.parseColorSafe(tint)?.let {
                    view.imageTintList = ColorStateList.valueOf(it)
                }
            }
            if (attrs.optString("adjustViewBounds") == "true") {
                view.adjustViewBounds = true
            }
        }

        if (view is ProgressBar) {
            attrs.optString("max", "").toIntOrNull()?.let { view.max = it }
            attrs.optString("progress", "").toIntOrNull()?.let { view.progress = it }
            val pTint = attrs.optString("progressTint", "")
            if (pTint.isNotBlank()) {
                DrawableFactory.parseColorSafe(pTint)?.let {
                    view.progressTintList = ColorStateList.valueOf(it)
                }
            }
        }
    }

    private fun buildLayoutParams(
        parent: ViewGroup?,
        attrs: JSONObject,
        constraints: JSONObject?,
        relativeRules: JSONObject?,
        idMap: Map<String, Int>,
        density: Float,
        fontScale: Float
    ): ViewGroup.LayoutParams {
        val w = parseSizeParam(attrs.optString("layout_width", "wrap_content"), density, fontScale)
        val h = parseSizeParam(attrs.optString("layout_height", "wrap_content"), density, fontScale)

        val lp: ViewGroup.LayoutParams = when (parent) {
            is ConstraintLayout -> ConstraintLayout.LayoutParams(w, h).also { cp ->
                if (constraints != null) applyConstraintParams(cp, constraints, attrs, idMap, density, fontScale)
            }
            is LinearLayout -> LinearLayout.LayoutParams(w, h).also { llp ->
                attrs.optString("layout_weight", "").toFloatOrNull()?.let { llp.weight = it }
                attrs.optString("layout_gravity", "").takeIf { it.isNotBlank() }?.let {
                    llp.gravity = parseGravity(it)
                }
            }
            is FrameLayout -> FrameLayout.LayoutParams(w, h).also { flp ->
                attrs.optString("layout_gravity", "").takeIf { it.isNotBlank() }?.let {
                    flp.gravity = parseGravity(it)
                }
            }
            is RelativeLayout -> RelativeLayout.LayoutParams(w, h).also { rlp ->
                if (relativeRules != null) applyRelativeRules(rlp, relativeRules, idMap)
            }
            is GridLayout -> GridLayout.LayoutParams().also { glp ->
                glp.width = w
                glp.height = h
                val colSpecWeight = attrs.optString("layout_columnWeight", "").toFloatOrNull()
                val rowSpecWeight = attrs.optString("layout_rowWeight", "").toFloatOrNull()
                val colSpan = attrs.optString("layout_columnSpan", "1").toIntOrNull() ?: 1
                val rowSpan = attrs.optString("layout_rowSpan", "1").toIntOrNull() ?: 1
                val colStart = attrs.optString("layout_column", "").toIntOrNull() ?: GridLayout.UNDEFINED
                val rowStart = attrs.optString("layout_row", "").toIntOrNull() ?: GridLayout.UNDEFINED
                val g = attrs.optString("layout_gravity", "")
                val align = if (g.isNotBlank()) GridLayout.spec(rowStart, rowSpan, parseGravity(g)) else null
                if (colSpecWeight != null) {
                    glp.columnSpec = GridLayout.spec(colStart, colSpan, colSpecWeight)
                } else if (colStart != GridLayout.UNDEFINED || colSpan > 1) {
                    glp.columnSpec = GridLayout.spec(colStart, colSpan)
                }
                if (rowSpecWeight != null) {
                    glp.rowSpec = GridLayout.spec(rowStart, rowSpan, rowSpecWeight)
                } else if (align != null) {
                    glp.rowSpec = align
                } else if (rowStart != GridLayout.UNDEFINED || rowSpan > 1) {
                    glp.rowSpec = GridLayout.spec(rowStart, rowSpan)
                }
            }
            else -> ViewGroup.MarginLayoutParams(w, h)
        }

        if (lp is ViewGroup.MarginLayoutParams) {
            val mAll = parseOptionalPx(attrs, "layout_margin", density, fontScale) ?: 0
            val mH = parseOptionalPx(attrs, "layout_marginHorizontal", density, fontScale)
            val mV = parseOptionalPx(attrs, "layout_marginVertical", density, fontScale)
            val mStart = parseOptionalPx(attrs, "layout_marginStart", density, fontScale)
                ?: parseOptionalPx(attrs, "layout_marginLeft", density, fontScale)
                ?: mH ?: mAll
            val mEnd = parseOptionalPx(attrs, "layout_marginEnd", density, fontScale)
                ?: parseOptionalPx(attrs, "layout_marginRight", density, fontScale)
                ?: mH ?: mAll
            val mTop = parseOptionalPx(attrs, "layout_marginTop", density, fontScale) ?: mV ?: mAll
            val mBottom = parseOptionalPx(attrs, "layout_marginBottom", density, fontScale) ?: mV ?: mAll
            lp.marginStart = mStart
            lp.marginEnd = mEnd
            lp.topMargin = mTop
            lp.bottomMargin = mBottom
        }

        return lp
    }

    private fun applyConstraintParams(
        cp: ConstraintLayout.LayoutParams,
        c: JSONObject,
        attrs: JSONObject,
        idMap: Map<String, Int>,
        density: Float,
        fontScale: Float
    ) {
        fun refId(key: String): Int {
            val v = c.optString(key, "")
            if (v.isBlank() || v == "null") return ConstraintLayout.LayoutParams.UNSET
            return if (v == "parent") ConstraintLayout.LayoutParams.PARENT_ID else (idMap[v] ?: ConstraintLayout.LayoutParams.UNSET)
        }

        if (c.has("layout_constraintStart_toStartOf")) cp.startToStart = refId("layout_constraintStart_toStartOf")
        if (c.has("layout_constraintStart_toEndOf")) cp.startToEnd = refId("layout_constraintStart_toEndOf")
        if (c.has("layout_constraintEnd_toStartOf")) cp.endToStart = refId("layout_constraintEnd_toStartOf")
        if (c.has("layout_constraintEnd_toEndOf")) cp.endToEnd = refId("layout_constraintEnd_toEndOf")
        if (c.has("layout_constraintLeft_toLeftOf")) cp.leftToLeft = refId("layout_constraintLeft_toLeftOf")
        if (c.has("layout_constraintLeft_toRightOf")) cp.leftToRight = refId("layout_constraintLeft_toRightOf")
        if (c.has("layout_constraintRight_toLeftOf")) cp.rightToLeft = refId("layout_constraintRight_toLeftOf")
        if (c.has("layout_constraintRight_toRightOf")) cp.rightToRight = refId("layout_constraintRight_toRightOf")
        if (c.has("layout_constraintTop_toTopOf")) cp.topToTop = refId("layout_constraintTop_toTopOf")
        if (c.has("layout_constraintTop_toBottomOf")) cp.topToBottom = refId("layout_constraintTop_toBottomOf")
        if (c.has("layout_constraintBottom_toTopOf")) cp.bottomToTop = refId("layout_constraintBottom_toTopOf")
        if (c.has("layout_constraintBottom_toBottomOf")) cp.bottomToBottom = refId("layout_constraintBottom_toBottomOf")
        if (c.has("layout_constraintBaseline_toBaselineOf")) cp.baselineToBaseline = refId("layout_constraintBaseline_toBaselineOf")
        if (c.has("layout_constraintBaseline_toTopOf")) cp.baselineToTop = refId("layout_constraintBaseline_toTopOf")
        if (c.has("layout_constraintBaseline_toBottomOf")) cp.baselineToBottom = refId("layout_constraintBaseline_toBottomOf")

        c.optString("layout_constraintHorizontal_bias", "").toFloatOrNull()?.let { cp.horizontalBias = it }
        c.optString("layout_constraintVertical_bias", "").toFloatOrNull()?.let { cp.verticalBias = it }
        c.optString("layout_constraintHorizontal_weight", "").toFloatOrNull()?.let { cp.horizontalWeight = it }
        c.optString("layout_constraintVertical_weight", "").toFloatOrNull()?.let { cp.verticalWeight = it }

        c.optString("layout_constraintHorizontal_chainStyle", "").takeIf { it.isNotBlank() }?.let {
            cp.horizontalChainStyle = parseChainStyle(it)
        }
        c.optString("layout_constraintVertical_chainStyle", "").takeIf { it.isNotBlank() }?.let {
            cp.verticalChainStyle = parseChainStyle(it)
        }

        c.optString("layout_constraintDimensionRatio", "").takeIf { it.isNotBlank() }?.let {
            cp.dimensionRatio = it
        }

        c.optString("layout_constraintWidth_percent", "").toFloatOrNull()?.let {
            cp.matchConstraintDefaultWidth = ConstraintLayout.LayoutParams.MATCH_CONSTRAINT_PERCENT
            cp.matchConstraintPercentWidth = it
        }
        c.optString("layout_constraintHeight_percent", "").toFloatOrNull()?.let {
            cp.matchConstraintDefaultHeight = ConstraintLayout.LayoutParams.MATCH_CONSTRAINT_PERCENT
            cp.matchConstraintPercentHeight = it
        }

        c.optString("layout_constraintWidth_min", "").takeIf { it.isNotBlank() }?.let {
            cp.matchConstraintMinWidth = DrawableFactory.parseDimenPx(it, density, fontScale).roundToInt()
        }
        c.optString("layout_constraintWidth_max", "").takeIf { it.isNotBlank() }?.let {
            cp.matchConstraintMaxWidth = DrawableFactory.parseDimenPx(it, density, fontScale).roundToInt()
        }
        c.optString("layout_constraintHeight_min", "").takeIf { it.isNotBlank() }?.let {
            cp.matchConstraintMinHeight = DrawableFactory.parseDimenPx(it, density, fontScale).roundToInt()
        }
        c.optString("layout_constraintHeight_max", "").takeIf { it.isNotBlank() }?.let {
            cp.matchConstraintMaxHeight = DrawableFactory.parseDimenPx(it, density, fontScale).roundToInt()
        }

        // Gone margins
        parseOptionalPx(attrs, "layout_goneMarginStart", density, fontScale)?.let { cp.goneStartMargin = it }
        parseOptionalPx(attrs, "layout_goneMarginEnd", density, fontScale)?.let { cp.goneEndMargin = it }
        parseOptionalPx(attrs, "layout_goneMarginLeft", density, fontScale)?.let { cp.goneLeftMargin = it }
        parseOptionalPx(attrs, "layout_goneMarginRight", density, fontScale)?.let { cp.goneRightMargin = it }
        parseOptionalPx(attrs, "layout_goneMarginTop", density, fontScale)?.let { cp.goneTopMargin = it }
        parseOptionalPx(attrs, "layout_goneMarginBottom", density, fontScale)?.let { cp.goneBottomMargin = it }

        // Circular constraints
        val circleTarget = refId("layout_constraintCircle")
        if (circleTarget != ConstraintLayout.LayoutParams.UNSET) {
            cp.circleConstraint = circleTarget
            c.optString("layout_constraintCircleRadius", "").takeIf { it.isNotBlank() }?.let {
                cp.circleRadius = DrawableFactory.parseDimenPx(it, density, fontScale).roundToInt()
            }
            c.optString("layout_constraintCircleAngle", "").toFloatOrNull()?.let {
                cp.circleAngle = it
            }
        }
    }

    private fun applyRelativeRules(
        rlp: RelativeLayout.LayoutParams,
        rules: JSONObject,
        idMap: Map<String, Int>
    ) {
        fun addBool(key: String, verb: Int) {
            if (rules.optBoolean(key, false)) rlp.addRule(verb)
        }
        fun addRef(key: String, verb: Int) {
            val idName = rules.optString(key, "")
            idMap[idName]?.let { rlp.addRule(verb, it) }
        }
        addBool("layout_alignParentStart", RelativeLayout.ALIGN_PARENT_START)
        addBool("layout_alignParentEnd", RelativeLayout.ALIGN_PARENT_END)
        addBool("layout_alignParentLeft", RelativeLayout.ALIGN_PARENT_LEFT)
        addBool("layout_alignParentRight", RelativeLayout.ALIGN_PARENT_RIGHT)
        addBool("layout_alignParentTop", RelativeLayout.ALIGN_PARENT_TOP)
        addBool("layout_alignParentBottom", RelativeLayout.ALIGN_PARENT_BOTTOM)
        addBool("layout_centerInParent", RelativeLayout.CENTER_IN_PARENT)
        addBool("layout_centerHorizontal", RelativeLayout.CENTER_HORIZONTAL)
        addBool("layout_centerVertical", RelativeLayout.CENTER_VERTICAL)
        addRef("layout_toStartOf", RelativeLayout.START_OF)
        addRef("layout_toEndOf", RelativeLayout.END_OF)
        addRef("layout_toLeftOf", RelativeLayout.LEFT_OF)
        addRef("layout_toRightOf", RelativeLayout.RIGHT_OF)
        addRef("layout_above", RelativeLayout.ABOVE)
        addRef("layout_below", RelativeLayout.BELOW)
        addRef("layout_alignStart", RelativeLayout.ALIGN_START)
        addRef("layout_alignEnd", RelativeLayout.ALIGN_END)
        addRef("layout_alignLeft", RelativeLayout.ALIGN_LEFT)
        addRef("layout_alignRight", RelativeLayout.ALIGN_RIGHT)
        addRef("layout_alignTop", RelativeLayout.ALIGN_TOP)
        addRef("layout_alignBottom", RelativeLayout.ALIGN_BOTTOM)
        addRef("layout_alignBaseline", RelativeLayout.ALIGN_BASELINE)
    }

    private fun parseChainStyle(raw: String): Int {
        return when (raw) {
            "spread_inside" -> ConstraintLayout.LayoutParams.CHAIN_SPREAD_INSIDE
            "packed" -> ConstraintLayout.LayoutParams.CHAIN_PACKED
            else -> ConstraintLayout.LayoutParams.CHAIN_SPREAD
        }
    }

    private fun parseSizeParam(raw: String, density: Float, fontScale: Float): Int {
        return when (raw.trim()) {
            "match_parent", "fill_parent" -> ViewGroup.LayoutParams.MATCH_PARENT
            "wrap_content", "" -> ViewGroup.LayoutParams.WRAP_CONTENT
            "0dp" -> 0
            else -> DrawableFactory.parseDimenPx(raw, density, fontScale).roundToInt()
        }
    }

    private fun parseOptionalPx(attrs: JSONObject, key: String, density: Float, fontScale: Float): Int? {
        if (!attrs.has(key)) return null
        val raw = attrs.optString(key, "")
        if (raw.isBlank()) return null
        return DrawableFactory.parseDimenPx(raw, density, fontScale).roundToInt()
    }

    private fun parseGravity(raw: String): Int {
        var result = Gravity.NO_GRAVITY
        for (part in raw.split('|')) {
            result = result or when (part.trim().lowercase()) {
                "center" -> Gravity.CENTER
                "center_horizontal" -> Gravity.CENTER_HORIZONTAL
                "center_vertical" -> Gravity.CENTER_VERTICAL
                "top" -> Gravity.TOP
                "bottom" -> Gravity.BOTTOM
                "start" -> Gravity.START
                "end" -> Gravity.END
                "left" -> Gravity.LEFT
                "right" -> Gravity.RIGHT
                "fill" -> Gravity.FILL
                "fill_horizontal" -> Gravity.FILL_HORIZONTAL
                "fill_vertical" -> Gravity.FILL_VERTICAL
                else -> Gravity.NO_GRAVITY
            }
        }
        return result
    }
}
