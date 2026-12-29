package com.xhln.host

import android.view.View
import android.view.ViewGroup
import org.json.JSONArray
import org.json.JSONObject

/**
 * Walks a measured and laid-out Android View hierarchy and extracts
 * root-relative & local bounds in dp, baseline, padding, margins, transforms, and z-order.
 */
object GeometryExtractor {
    fun extract(
        root: View,
        nodeMetaMap: Map<View, NodeMeta>,
        density: Float
    ): JSONArray {
        val result = JSONArray()
        var zCounter = 0
        fun walk(view: View, parentX: Int, parentY: Int) {
            val meta = nodeMetaMap[view]
            val absX = parentX + view.left
            val absY = parentY + view.top
            val lp = view.layoutParams as? ViewGroup.MarginLayoutParams

            val obj = JSONObject()
            obj.put("nodeId", meta?.nodeId ?: "")
            if (!meta?.androidId.isNullOrBlank()) {
                obj.put("androidId", meta?.androidId)
            } else {
                obj.put("androidId", JSONObject.NULL)
            }
            obj.put("type", meta?.type ?: view.javaClass.simpleName)

            obj.put("boundsDp", JSONObject().apply {
                put("x", round2(absX / density))
                put("y", round2(absY / density))
                put("width", round2(view.width / density))
                put("height", round2(view.height / density))
            })

            obj.put("localBoundsDp", JSONObject().apply {
                put("x", round2(view.left / density))
                put("y", round2(view.top / density))
                put("width", round2(view.width / density))
                put("height", round2(view.height / density))
            })

            obj.put("measuredSizeDp", JSONObject().apply {
                put("width", round2(view.measuredWidth / density))
                put("height", round2(view.measuredHeight / density))
            })

            obj.put("paddingDp", JSONObject().apply {
                put("left", round2(view.paddingLeft / density))
                put("top", round2(view.paddingTop / density))
                put("right", round2(view.paddingRight / density))
                put("bottom", round2(view.paddingBottom / density))
            })

            obj.put("marginDp", JSONObject().apply {
                put("left", round2((lp?.leftMargin ?: 0) / density))
                put("top", round2((lp?.topMargin ?: 0) / density))
                put("right", round2((lp?.rightMargin ?: 0) / density))
                put("bottom", round2((lp?.bottomMargin ?: 0) / density))
            })

            obj.put("baselineDp", if (view.baseline >= 0) round2(view.baseline / density) else JSONObject.NULL)
            obj.put("visibility", when (view.visibility) {
                View.INVISIBLE -> "invisible"
                View.GONE -> "gone"
                else -> "visible"
            })
            obj.put("elevation", round2(view.elevation / density))
            obj.put("alpha", round2(view.alpha.toDouble()))
            obj.put("rotation", round2(view.rotation.toDouble()))
            obj.put("scaleX", round2(view.scaleX.toDouble()))
            obj.put("scaleY", round2(view.scaleY.toDouble()))
            obj.put("translationX", round2(view.translationX / density))
            obj.put("translationY", round2(view.translationY / density))
            obj.put("scrollX", round2(view.scrollX / density))
            obj.put("scrollY", round2(view.scrollY / density))
            obj.put("zOrder", ++zCounter)

            val childrenArr = JSONArray()
            if (view is ViewGroup) {
                for (i in 0 until view.childCount) {
                    val child = view.getChildAt(i)
                    val childMeta = nodeMetaMap[child]
                    if (childMeta != null) {
                        val childObj = extractSingle(child, absX, absY, nodeMetaMap, density) { ++zCounter }
                        childrenArr.put(childObj)
                    } else if (child is ViewGroup) {
                        walk(child, absX, absY)
                    }
                }
            }
            obj.put("children", childrenArr)
            result.put(obj)
        }

        walk(root, 0, 0)
        return result
    }

    private fun extractSingle(
        view: View,
        parentX: Int,
        parentY: Int,
        nodeMetaMap: Map<View, NodeMeta>,
        density: Float,
        nextZ: () -> Int
    ): JSONObject {
        val meta = nodeMetaMap[view]
        val absX = parentX + view.left
        val absY = parentY + view.top
        val lp = view.layoutParams as? ViewGroup.MarginLayoutParams

        val obj = JSONObject()
        obj.put("nodeId", meta?.nodeId ?: "")
        if (!meta?.androidId.isNullOrBlank()) {
            obj.put("androidId", meta?.androidId)
        } else {
            obj.put("androidId", JSONObject.NULL)
        }
        obj.put("type", meta?.type ?: view.javaClass.simpleName)
        obj.put("boundsDp", JSONObject().apply {
            put("x", round2(absX / density))
            put("y", round2(absY / density))
            put("width", round2(view.width / density))
            put("height", round2(view.height / density))
        })
        obj.put("localBoundsDp", JSONObject().apply {
            put("x", round2(view.left / density))
            put("y", round2(view.top / density))
            put("width", round2(view.width / density))
            put("height", round2(view.height / density))
        })
        obj.put("measuredSizeDp", JSONObject().apply {
            put("width", round2(view.measuredWidth / density))
            put("height", round2(view.measuredHeight / density))
        })
        obj.put("paddingDp", JSONObject().apply {
            put("left", round2(view.paddingLeft / density))
            put("top", round2(view.paddingTop / density))
            put("right", round2(view.paddingRight / density))
            put("bottom", round2(view.paddingBottom / density))
        })
        obj.put("marginDp", JSONObject().apply {
            put("left", round2((lp?.leftMargin ?: 0) / density))
            put("top", round2((lp?.topMargin ?: 0) / density))
            put("right", round2((lp?.rightMargin ?: 0) / density))
            put("bottom", round2((lp?.bottomMargin ?: 0) / density))
        })
        obj.put("baselineDp", if (view.baseline >= 0) round2(view.baseline / density) else JSONObject.NULL)
        obj.put("visibility", when (view.visibility) {
            View.INVISIBLE -> "invisible"
            View.GONE -> "gone"
            else -> "visible"
        })
        obj.put("elevation", round2(view.elevation / density))
        obj.put("alpha", round2(view.alpha.toDouble()))
        obj.put("rotation", round2(view.rotation.toDouble()))
        obj.put("scaleX", round2(view.scaleX.toDouble()))
        obj.put("scaleY", round2(view.scaleY.toDouble()))
        obj.put("translationX", round2(view.translationX / density))
        obj.put("translationY", round2(view.translationY / density))
        obj.put("scrollX", round2(view.scrollX / density))
        obj.put("scrollY", round2(view.scrollY / density))
        obj.put("zOrder", nextZ())

        val childrenArr = JSONArray()
        if (view is ViewGroup) {
            for (i in 0 until view.childCount) {
                childrenArr.put(extractSingle(view.getChildAt(i), absX, absY, nodeMetaMap, density, nextZ))
            }
        }
        obj.put("children", childrenArr)
        return obj
    }

    private fun round2(value: Float): Double = kotlin.math.round(value * 100.0) / 100.0
    private fun round2(value: Double): Double = kotlin.math.round(value * 100.0) / 100.0
}
