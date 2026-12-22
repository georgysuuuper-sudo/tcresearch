$(function () {
	var latest_version = "5.1.3";

	$.each(version_dictionary, function (key, version_data) {
		$("#version").append($("<option></option>").val(key).text(key));
	});

	var aspects = [];
	var addon_aspects = [];
	var combinations = {};
	var graph = {};

	var $version = $("#version");
	var $fromSel = $("#fromSel");
	var $toSel = $("#toSel");
	var $avail = $("#avail");
	var $results = $("#results");
	var $combination_box = $("#combination_box");
	var $spinner = $("#spinner");
	var reduceMotion = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };

	function prefersReducedMotion() {
		return !!(reduceMotion && reduceMotion.matches);
	}

	function escapeHtml(value) {
		return String(value).replace(/[&<>"']/g, function (ch) {
			return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
		});
	}

	$version.val(latest_version);
	var version = latest_version;

	function connect(aspect1, aspect2) {
		function addConnection(from, to) {
			if (!(from in graph)) graph[from] = [];
			graph[from].push(to);
		}
		addConnection(aspect1, aspect2);
		addConnection(aspect2, aspect1);
	}

	function aspectSort(a, b) {
		return (a == b) ? 0 : (translate[a] < translate[b]) ? -1 : 1;
	}

	function ddDataSort(a, b) {
		return (a.text == b.text) ? 0 : (a.text < b.text) ? -1 : 1;
	}

	function find(from, to, steps) {
		function search(queue, to, visited) {
			while (!queue.isEmpty()) {
				var element = queue.dequeue();
				var node = element.path.pop();
				if (!(node in visited) || visited[node].indexOf(element.path.length) < 0) {
					element.path.push(node);
					if (node == to && element.path.length > steps + 1) return element.path;
					graph[node].forEach(function (entry) {
						var newpath = element.path.slice();
						newpath.push(entry);
						queue.enqueue({ "path": newpath, "length": element.length + getWeight(entry) });
					});
					if (!(node in visited)) visited[node] = [];
					visited[node].push(element.path.length - 1);
				}
			}
			return null;
		}

		var queue = new buckets.PriorityQueue(function (a, b) {
			return b.length - a.length;
		});
		queue.enqueue({ "path": [from], "length": 0 });
		var visited = {};
		return search(queue, to, visited);
	}

	function getWeight(aspect) {
		var el = $("#avail #" + aspect);
		return (el.hasClass("unavail")) ? 100 : 1;
	}

	function push_addons(aspects, combinations) {
		addon_aspects = [];
		$.each(addon_dictionary, function (key, addon_info) {
			var $chip = $("<label class='addon-chip'></label>");
			var $input = $("<input type='checkbox' class='addon_toggle'>").attr("id", key);
			$chip.append($input).append($("<span></span>").text(addon_info["name"]));
			$("#addons").append($chip);
			$.each(addon_info["aspects"], function (number, aspect) {
				addon_aspects.push(aspect);
			});
			$.each(addon_info["combinations"], function (combination_name, combination) {
				combinations[combination_name] = combination;
			});
		});
		addon_aspects = addon_aspects.sort(aspectSort);
		$.each(addon_aspects, function (number, aspect) {
			aspects.push(aspect);
		});
	}

	function setAspectAvailable($el, available) {
		$el.toggleClass("unavail", !available).attr("aria-pressed", available ? "true" : "false");
	}

	function toggle(obj) {
		setAspectAvailable($(obj), $(obj).hasClass("unavail"));
	}

	function toggle_addons(aspect_list) {
		aspect_list.forEach(function (e) {
			setAspectAvailable($("#avail #" + e), false);
		});
	}

	function formatAspectName(string) {
		return string.charAt(0).toUpperCase() + string.slice(1);
	}

	function formatSelectAspect(aspect) {
		return '<div class="aspect"><img src="aspects/color/' + translate[aspect] + '.png" alt="" /><div>' + formatAspectName(translate[aspect]) + '</div><div class="desc">' + aspect + '</div></div>';
	}

	function clampSteps(value) {
		var n = parseInt(value, 10);
		if (isNaN(n)) n = 1;
		return Math.max(1, Math.min(10, n));
	}

	/* ---------- Crafting preview tooltip ---------- */

	function fillCombinationSlot(selector, aspect) {
		$(selector).empty()
			.append($("<img alt=''>").attr("src", "aspects/color/" + translate[aspect] + ".png"))
			.append($("<div class='name'></div>").text(formatAspectName(translate[aspect])))
			.append($("<div class='desc'></div>").text(aspect));
	}

	function hideCombinationBox() {
		$combination_box.removeClass("is-visible").attr("aria-hidden", "true");
	}

	function positionCombinationBox(x, y) {
		var pad = 12, gap = 16;
		var w = $combination_box.outerWidth(), h = $combination_box.outerHeight();
		var left = x + gap;
		var top = y + gap;
		if (left + w > $(window).width() - pad) left = Math.max(pad, x - w - gap);
		if (top + h > $(window).height() - pad) top = Math.max(pad, y - h - gap);
		$combination_box.css({ left: left + "px", top: top + "px" });
	}

	function showCombinationBox(aspect, x, y) {
		var combination = combinations[aspect];
		if (!combination || $.inArray(aspect, version_dictionary[version]["base_aspects"]) >= 0) {
			hideCombinationBox();
			return;
		}
		fillCombinationSlot("#left", combination[0]);
		fillCombinationSlot("#right", combination[1]);
		fillCombinationSlot("#equals", aspect);
		$combination_box.addClass("is-visible").attr("aria-hidden", "false");
		positionCombinationBox(x, y);
	}

	$avail.on("mouseenter", ".aspect", function (e) {
		showCombinationBox($(this).attr("id"), e.clientX, e.clientY);
	});

	$avail.on("mousemove", ".aspect", function (e) {
		if ($combination_box.hasClass("is-visible")) positionCombinationBox(e.clientX, e.clientY);
	});

	$avail.on("mouseleave", ".aspect", hideCombinationBox);

	/* Keyboard users get the same recipe preview anchored to the focused aspect. */
	$avail.on("focusin", ".aspect", function () {
		var el = this;
		var keyboardFocus = true;
		try {
			keyboardFocus = el.matches(":focus-visible");
		} catch (err) {}
		if (!keyboardFocus) return;
		var rect = el.getBoundingClientRect();
		showCombinationBox($(el).attr("id"), rect.left + Math.min(rect.width / 2, 90), rect.top + 8);
	});

	$avail.on("focusout", ".aspect", hideCombinationBox);
	$(window).on("scroll blur", hideCombinationBox);

	/* ---------- Toast ---------- */

	var $toastRegion = $("#toast_region");
	var toastTimer = null;
	var toastRemaining = 0;
	var toastStartedAt = 0;
	var toastState = null;

	function toastIcon(name) {
		if (name === "check") {
			return "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M5 12.5l4.2 4.2L19 6.8'/></svg>";
		}
		if (name === "alert") {
			return "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><circle cx='12' cy='12' r='9'/><path d='M12 7.5v5.5M12 16.4v.1'/></svg>";
		}
		return "";
	}

	function clearToastTimer() {
		if (toastTimer) {
			clearTimeout(toastTimer);
			toastTimer = null;
		}
	}

	function scheduleToastHide(ms) {
		clearToastTimer();
		toastRemaining = ms;
		toastStartedAt = Date.now();
		toastTimer = setTimeout(function () {
			toastTimer = null;
			hideToast();
		}, ms);
	}

	function pauseToastTimer() {
		if (!toastTimer) return;
		clearTimeout(toastTimer);
		toastTimer = null;
		toastRemaining = Math.max(0, toastRemaining - (Date.now() - toastStartedAt));
	}

	function resumeToastTimer() {
		if (!toastState || toastTimer) return;
		if (toastRemaining <= 0) {
			hideToast();
			return;
		}
		toastStartedAt = Date.now();
		toastTimer = setTimeout(function () {
			toastTimer = null;
			hideToast();
		}, toastRemaining);
	}

	function hideToast(immediate) {
		if (!toastState) return;
		var state = toastState;
		toastState = null;
		clearToastTimer();
		var $el = state.$el;
		$el.off(".toast");
		if (state.focusFallback && $.contains($el[0], document.activeElement)) {
			state.focusFallback();
		}
		if (immediate || prefersReducedMotion()) {
			$el.remove();
			return;
		}
		$el.removeClass("is-leaving").addClass("is-leaving");
		setTimeout(function () {
			$el.remove();
		}, 180);
	}

	function showToast(options) {
		if (!options || !options.message) return;
		if (toastState) {
			clearToastTimer();
			toastState.$el.off(".toast").remove();
			toastState = null;
		}
		var $toast = $("<div class='toast'></div>");
		var icon = toastIcon(options.icon);
		if (icon) $toast.append(icon);
		$toast.append($("<span class='toast-msg'></span>").text(options.message));
		if (options.actionLabel && typeof options.onAction === "function") {
			var onAction = options.onAction;
			var $action = $("<button type='button' class='toast-action'></button>").text(options.actionLabel);
			$action.on("click", function () {
				hideToast();
				onAction();
			});
			$toast.append($action);
		}
		$toastRegion.empty().append($toast);
		toastState = { $el: $toast, focusFallback: options.focusFallback || null };
		$toast.on("mouseenter.toast focusin.toast", pauseToastTimer);
		$toast.on("mouseleave.toast", resumeToastTimer);
		$toast.on("focusout.toast", function (e) {
			if (e.relatedTarget && $.contains(this, e.relatedTarget)) return;
			resumeToastTimer();
		});
		scheduleToastHide(options.duration || 2600);
	}

	/* ---------- Clipboard ---------- */

	function legacyCopy(text) {
		var ta = document.createElement("textarea");
		ta.value = text;
		ta.setAttribute("readonly", "");
		ta.style.position = "fixed";
		ta.style.top = "0";
		ta.style.left = "-9999px";
		ta.style.opacity = "0";
		document.body.appendChild(ta);
		var selection = document.getSelection ? document.getSelection() : null;
		var previous = selection && selection.rangeCount > 0 ? selection.getRangeAt(0) : null;
		ta.select();
		ta.setSelectionRange(0, ta.value.length);
		var ok = false;
		try {
			ok = document.execCommand("copy");
		} catch (err) {
			ok = false;
		}
		document.body.removeChild(ta);
		if (previous && selection) {
			selection.removeAllRanges();
			selection.addRange(previous);
		}
		return ok;
	}

	function copyTextToClipboard(text) {
		if (navigator.clipboard && window.isSecureContext && navigator.clipboard.writeText) {
			return navigator.clipboard.writeText(text).then(function () {
				return true;
			}, function () {
				return legacyCopy(text);
			});
		}
		return Promise.resolve(legacyCopy(text));
	}

	/* ---------- Results ---------- */

	function resultCards() {
		return $results.children(".result-card").not(".is-leaving");
	}

	function updateResultsState() {
		var count = resultCards().length;
		$("#results_empty").toggle(count === 0);
		var $count = $("#results_count");
		if (count > 0) {
			$count.text(count === 1 ? "1 chain" : count + " chains").removeAttr("hidden");
		} else {
			$count.text("").attr("hidden", "hidden");
		}
		$("#close_results").prop("disabled", count === 0);
	}

	function closeAllResults() {
		$results.children(".result-card").remove();
		hideToast(true);
		updateResultsState();
	}

	function scrollResultIntoView($card) {
		if (!$card || !$card.length) return;
		var el = $card[0];
		if (typeof el.scrollIntoView !== "function") return;
		var rect = el.getBoundingClientRect();
		var vh = window.innerHeight || document.documentElement.clientHeight;
		if (rect.top < 0 || rect.bottom > vh) {
			try {
				el.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "nearest" });
			} catch (err) {
				el.scrollIntoView();
			}
		}
	}

	function swipeHintMarkup() {
		return "<div class='result-swipe-hint' aria-hidden='true'>" +
			"<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round'><path d='M6 6l12 12M18 6L6 18'/></svg>" +
			"</div>";
	}

	function run() {
		var from = $fromSel.select2("val");
		var to = $toSel.select2("val");
		var minSteps = clampSteps($spinner.val());
		$spinner.val(minSteps);
		if (!from || !to) {
			showToast({ message: "Pick both aspects first", icon: "alert", duration: 2600 });
			return;
		}

		var path = find(from, to, minSteps);
		var id = from + "to" + to;
		var title = formatAspectName(translate[from]) + " \u2192 " + formatAspectName(translate[to]);
		var step_count = 0;
		var aspect_count = {};
		$.each(aspects, function (index, value) {
			aspect_count[value] = 0;
		});

		$("#" + id).remove();
		var $card = $("<section class='result-card'></section>").attr("id", id);
		$card.append(swipeHintMarkup());
		var $surface = $("<div class='result-surface'></div>");
		var $heading = $("<div class='result-heading'></div>");
		$heading.append($("<div class='result-kicker'></div>").text("Connection"));
		$heading.append($("<h3 class='result-title'></h3>").text(title));
		var $head = $("<header class='result-head'></header>");
		$head.append($heading);
		var $actions = $("<div class='result-actions'></div>");
		if (path) {
			$actions.append(
				"<button type='button' class='result-copy' title='Copy chain' aria-label='Copy chain'>" +
					"<svg class='icon-link' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M10 13.5a4 4 0 0 0 5.7.4l3-3a4 4 0 0 0-5.7-5.7l-1.4 1.4'/><path d='M14 10.5a4 4 0 0 0-5.7-.4l-3 3a4 4 0 0 0 5.7 5.7l1.4-1.4'/></svg>" +
					"<svg class='icon-check' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M5 12.5l4.2 4.2L19 6.8'/></svg>" +
				"</button>"
			);
		}
		$actions.append("<button type='button' class='result-close' title='Close' aria-label='Close result'>&times;</button>");
		$head.append($actions);
		$surface.append($head);

		if (!path) {
			$surface.append($("<p class='result-none'></p>").text("No connection found. Try changing Min. Steps, enabling addons or enabling more aspects."));
			$card.append($surface);
			$results.prepend($card);
			updateResultsState();
			scrollResultIntoView($card);
			return;
		}

		var $chain = $("<ol class='result-chain'></ol>");
		var names = [];
		var loop_count = 0;
		path.forEach(function (e) {
			loop_count++;
			var name = formatAspectName(translate[e]);
			names.push(name);
			if (loop_count != 1 && loop_count != path.length) {
				aspect_count[e]++;
				step_count++;
			}
			var delay = (Math.min(loop_count - 1, 9) * 28) + "ms";
			if (loop_count > 1) {
				$chain.append($("<li class='chain-arrow' aria-hidden='true'>&darr;</li>").css("animation-delay", delay));
			}
			var $node = $("<li class='chain-node'></li>").css("animation-delay", delay);
			$node.append($("<img alt=''>").attr("src", "aspects/color/" + translate[e] + ".png"));
			var $text = $("<div class='chain-text'></div>");
			$text.append($("<div class='chain-name'></div>").text(name));
			$text.append($("<div class='chain-desc'></div>").text(e));
			$node.append($text);
			$chain.append($node);
		});
		$surface.append($chain);
		$card.data("copyText", names.join(" \u2192 "));

		var $used = $("<div class='aspects-used'></div>");
		$used.append($("<div class='used-title'></div>").text("Aspects Used"));
		var $usedList = $("<ul class='aspects-used-list'></ul>");
		aspects.forEach(function (aspect) {
			var count = aspect_count[aspect];
			if (count > 0) {
				var $item = $("<li></li>")
					.attr("title", translate[aspect] + ": " + count)
					.css("background-image", "url('aspects/color/" + translate[aspect] + ".png')");
				$item.append($("<span class='used-count'></span>").text(count));
				$usedList.append($item);
			}
		});
		$used.append($usedList);
		var $total = $("<div class='total-steps'></div>");
		$total.append("Total Steps: ");
		$total.append($("<strong></strong>").text(step_count));
		$used.append($total);
		$surface.append($used);

		$card.append($surface);
		$results.prepend($card);
		updateResultsState();
		scrollResultIntoView($card);
	}

	/* ---------- Result card: copy, swipe to close, undo ---------- */

	var COPY_FEEDBACK_MS = 1600;
	var SWIPE_AXIS_LOCK = 8;
	var SWIPE_COMMIT_MIN = 96;

	function focusResultTarget() {
		var $next = resultCards().first();
		if ($next.length) {
			$next.find(".result-close").trigger("focus");
		} else {
			$("#find_connection").trigger("focus");
		}
	}

	function setCopied($btn) {
		var timer = $btn.data("copyTimer");
		if (timer) clearTimeout(timer);
		$btn.addClass("is-copied");
		$btn.data("copyTimer", setTimeout(function () {
			$btn.removeClass("is-copied").removeData("copyTimer");
		}, COPY_FEEDBACK_MS));
	}

	$results.on("click", ".result-copy", function () {
		var $btn = $(this);
		var $card = $btn.closest(".result-card");
		var text = $card.data("copyText");
		if (!text) return;
		copyTextToClipboard(text).then(function (ok) {
			if (ok) {
				setCopied($btn);
				showToast({ message: "Chain copied", icon: "check", duration: 2400, focusFallback: function () { $btn.trigger("focus"); } });
			} else {
				showToast({ message: "Couldn't copy the chain. Try again.", icon: "alert", duration: 3200, focusFallback: function () { $btn.trigger("focus"); } });
			}
		});
	});

	function resetSwipeVisual($card) {
		$card.children(".result-surface").css("transform", "");
		$card.children(".result-swipe-hint").css("opacity", "").find("svg").css("transform", "");
	}

	function collapseCard($card, done) {
		var el = $card[0];
		var height = el.offsetHeight;
		$card.addClass("is-leaving");
		$card.css({ height: height + "px", marginBottom: "0px" });
		void el.offsetHeight;
		$card.css({ height: "0px", marginBottom: "-12px", opacity: "0" });
		var finished = false;
		function finish() {
			if (finished) return;
			finished = true;
			if (done) done();
		}
		$card.one("transitionend", function (e) {
			var orig = e.originalEvent;
			if (e.target === el && orig && orig.propertyName === "height") finish();
		});
		setTimeout(finish, prefersReducedMotion() ? 0 : 280);
	}

	function finalizeDismiss($card, undoable, restoreFocus) {
		var anchor = $card[0].nextSibling;
		collapseCard($card, function () {
			$card.detach();
			updateResultsState();
			if (undoable) {
				showToast({
					message: "Chain closed",
					actionLabel: "Undo",
					duration: 5000,
					onAction: function () {
						restoreCard($card, anchor);
					},
					focusFallback: focusResultTarget
				});
			}
		});
		if (restoreFocus) {
			setTimeout(function () {
				var active = document.activeElement;
				if (!active || active === document.body || $.contains($card[0], active)) focusResultTarget();
			}, 0);
		}
	}

	function dismissCard($card, options) {
		if (!$card || !$card.length || $card.hasClass("is-leaving")) return;
		options = options || {};
		$card.removeClass("is-swiping is-returning");
		resetSwipeVisual($card);
		finalizeDismiss($card, options.undoable, options.restoreFocus);
	}

	function restoreCard($card, anchor) {
		var id = $card[0].id;
		if (id) {
			$results.children(".result-card").filter(function () {
				return this.id === id;
			}).remove();
		}
		$card.removeClass("is-leaving is-swiping is-returning").css({ height: "", marginBottom: "", opacity: "" });
		resetSwipeVisual($card);
		if (anchor && anchor.parentNode === $results[0]) {
			$results[0].insertBefore($card[0], anchor);
		} else {
			$results.prepend($card);
		}
		updateResultsState();
		scrollResultIntoView($card);
		var $close = $card.find(".result-close");
		if ($close.length) $close.trigger("focus");
		showToast({ message: "Chain restored", icon: "check", duration: 2000, focusFallback: focusResultTarget });
	}

	var swipe = null;

	function swipeReset() {
		swipe = null;
	}

	/* Pointer events are not in jQuery 1.7's event property whitelist, so read the native event. */
	function nativePointer(e) {
		return e.originalEvent || e;
	}

	$(document).on("pointerdown", function (e) {
		var oe = nativePointer(e);
		if (oe.button !== undefined && oe.button !== 0) return;
		if (swipe) return;
		var $card = $(e.target).closest(".result-card");
		if (!$card.length || !$card.closest("#results").length) return;
		if ($card.hasClass("is-leaving") || $card.hasClass("is-swiping") || $card.hasClass("is-returning")) return;
		if ($(e.target).closest("button, a, input, textarea, select, label").length) return;
		swipe = {
			card: $card,
			surface: $card.children(".result-surface"),
			hint: $card.children(".result-swipe-hint"),
			pointerId: oe.pointerId,
			startX: oe.clientX,
			startY: oe.clientY,
			lastX: oe.clientX,
			lastTime: Date.now(),
			velocity: 0,
			dx: 0,
			locked: false,
			active: false
		};
	});

	$(document).on("pointermove", function (e) {
		var oe = nativePointer(e);
		if (!swipe || oe.pointerId !== swipe.pointerId) return;
		var dx = oe.clientX - swipe.startX;
		var dy = oe.clientY - swipe.startY;
		if (!swipe.locked) {
			if (Math.abs(dx) < SWIPE_AXIS_LOCK && Math.abs(dy) < SWIPE_AXIS_LOCK) return;
			if (Math.abs(dy) > Math.abs(dx)) {
				swipeReset();
				return;
			}
			swipe.locked = true;
			swipe.active = true;
			swipe.card.addClass("is-swiping");
			try {
				swipe.card[0].setPointerCapture(swipe.pointerId);
			} catch (err) {}
		}
		e.preventDefault();
		var now = Date.now();
		var dt = Math.max(1, now - swipe.lastTime);
		var instant = (oe.clientX - swipe.lastX) / dt;
		swipe.velocity = swipe.velocity * 0.65 + instant * 0.35;
		swipe.lastX = oe.clientX;
		swipe.lastTime = now;
		swipe.dx = dx > 0 ? dx : dx * 0.22;
		swipe.surface[0].style.transform = "translateX(" + swipe.dx.toFixed(1) + "px)";
		var progress = Math.max(0, Math.min(1, dx / SWIPE_COMMIT_MIN));
		swipe.hint[0].style.opacity = dx > 0 ? (0.35 + 0.65 * progress).toFixed(3) : "0";
		swipe.hint.find("svg")[0].style.transform = "scale(" + (0.6 + 0.4 * progress).toFixed(3) + ")";
	});

	$(document).on("pointerup pointercancel", function (e) {
		var oe = nativePointer(e);
		if (!swipe || oe.pointerId !== swipe.pointerId) return;
		var s = swipe;
		swipeReset();
		if (!s.active) return;
		if (s.card[0].releasePointerCapture) {
			try {
				if (s.card[0].hasPointerCapture(s.pointerId)) s.card[0].releasePointerCapture(s.pointerId);
			} catch (err) {}
		}
		var width = s.card[0].offsetWidth || 300;
		var threshold = Math.min(SWIPE_COMMIT_MIN, width * 0.35);
		var committed = oe.type === "pointerup" && (s.dx >= threshold || (s.dx > 28 && s.velocity > 0.45));
		if (committed) {
			s.card.removeClass("is-swiping").addClass("is-leaving");
			s.surface[0].style.transform = "translateX(" + (width + 24) + "px)";
			s.hint[0].style.opacity = "1";
			s.hint.find("svg")[0].style.transform = "scale(1)";
			setTimeout(function () {
				finalizeDismiss(s.card, true, false);
			}, prefersReducedMotion() ? 0 : 200);
		} else {
			s.card.removeClass("is-swiping").addClass("is-returning");
			s.surface[0].style.transform = "";
			s.hint[0].style.opacity = "0";
			s.hint.find("svg")[0].style.transform = "";
			var finished = false;
			function settle() {
				if (finished) return;
				finished = true;
				s.card.removeClass("is-returning");
				resetSwipeVisual(s.card);
			}
			$(s.surface[0]).one("transitionend", function (ev) {
				var orig = ev.originalEvent;
				if (ev.target === s.surface[0] && orig && orig.propertyName === "transform") settle();
			});
			setTimeout(settle, prefersReducedMotion() ? 0 : 380);
		}
	});

	function cancelSwipe() {
		if (!swipe) return;
		var s = swipe;
		swipeReset();
		if (s.active) {
			s.card.removeClass("is-swiping is-returning");
			resetSwipeVisual(s.card);
		}
	}

	$(window).on("blur", cancelSwipe);

	/* ---------- Theme switch ---------- */

	var $themeToggle = $("#theme_toggle");

	function getTheme() {
		return document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
	}

	function applyTheme(theme, persist) {
		var dark = theme === "dark";
		if (dark) {
			document.documentElement.setAttribute("data-theme", "dark");
		} else {
			document.documentElement.removeAttribute("data-theme");
		}
		var label = dark ? "Switch to light theme" : "Switch to dark theme";
		$themeToggle.attr("aria-label", label).attr("title", label).attr("aria-pressed", dark ? "true" : "false");
		$("meta[name='theme-color']").attr("content", dark ? "#121019" : "#f6f4fb");
		if (persist) {
			try {
				localStorage.setItem("tc-theme", theme);
			} catch (err) {}
		}
	}

	$themeToggle.on("click", function () {
		applyTheme(getTheme() === "dark" ? "light" : "dark", true);
	});

	applyTheme(getTheme(), false);

	/* ---------- GribLand preset ---------- */

	var GRIB_VERSION = "4.2.2.0";
	var GRIB_ADDONS = ["fm", "mb"];
	var $gribToggle = $("#grib_toggle");
	var gribActive = false;
	var gribPrevVersion = null;

	function isGribPresetActive() {
		if ($version.val() !== GRIB_VERSION) return false;
		return GRIB_ADDONS.every(function (id) {
			var $input = $("#addons #" + id);
			return $input.length > 0 && $input.prop("checked");
		});
	}

	function syncGribToggle() {
		gribActive = isGribPresetActive();
		$gribToggle.toggleClass("is-on", gribActive).attr("aria-checked", gribActive ? "true" : "false");
	}

	/* Soft synthesized UI chime (Web Audio, no external assets) */

	var uiAudioCtx = null;

	function playUiChime(rising) {
		var AudioCtor = window.AudioContext || window.webkitAudioContext;
		if (!AudioCtor) return;
		if (!uiAudioCtx) {
			try {
				uiAudioCtx = new AudioCtor();
			} catch (err) {
				return;
			}
		}
		if (uiAudioCtx.state === "suspended") {
			try {
				uiAudioCtx.resume();
			} catch (err) {}
		}
		var now = uiAudioCtx.currentTime;
		function tone(freq, start, duration, peak, type) {
			var osc = uiAudioCtx.createOscillator();
			var gain = uiAudioCtx.createGain();
			osc.type = type || "sine";
			osc.frequency.setValueAtTime(freq, now + start);
			gain.gain.setValueAtTime(0.0001, now + start);
			gain.gain.exponentialRampToValueAtTime(peak, now + start + 0.018);
			gain.gain.exponentialRampToValueAtTime(0.0001, now + start + duration);
			osc.connect(gain);
			gain.connect(uiAudioCtx.destination);
			osc.start(now + start);
			osc.stop(now + start + duration + 0.03);
		}
		if (rising) {
			tone(659.25, 0, 0.20, 0.045, "sine");        /* E5 */
			tone(880.00, 0.085, 0.28, 0.040, "sine");    /* A5 */
			tone(1318.51, 0.085, 0.22, 0.014, "sine");   /* E6 shimmer */
		} else {
			tone(880.00, 0, 0.18, 0.036, "sine");        /* A5 */
			tone(659.25, 0.075, 0.24, 0.036, "sine");    /* E5 */
		}
	}

	function enableAddon(id, enable) {
		var $input = $("#addons #" + id);
		if ($input.length && $input.prop("checked") !== enable) {
			$input.prop("checked", enable).trigger("change");
		}
	}

	$gribToggle.on("click", function () {
		var turningOn = !gribActive;
		playUiChime(turningOn);
		if (turningOn) {
			gribPrevVersion = $version.val();
			if ($version.val() !== GRIB_VERSION) {
				$version.val(GRIB_VERSION).trigger("change");
			}
			GRIB_ADDONS.forEach(function (id) {
				enableAddon(id, true);
			});
		} else {
			GRIB_ADDONS.forEach(function (id) {
				enableAddon(id, false);
			});
			if (gribPrevVersion && gribPrevVersion !== GRIB_VERSION && $version.val() === GRIB_VERSION) {
				$version.val(gribPrevVersion).trigger("change");
			}
			gribPrevVersion = null;
		}
		syncGribToggle();
	});

	/* ---------- Aspect selection & options ---------- */

	$("#addons").on("change", ".addon_toggle", function () {
		var addon = $(this).attr("id");
		var enable = this.checked;
		addon_dictionary[addon]["aspects"].forEach(function (e) {
			setAspectAvailable($("#avail #" + e), enable);
		});
		syncGribToggle();
	});

	$("#sel_all").on("click", function () {
		$avail.find(".aspect").each(function () {
			setAspectAvailable($(this), true);
		});
		$(".addon_toggle").prop("checked", true);
		syncGribToggle();
	});

	$("#desel_all").on("click", function () {
		$avail.find(".aspect").each(function () {
			setAspectAvailable($(this), false);
		});
		$(".addon_toggle").prop("checked", false);
		syncGribToggle();
	});

	$avail.on("click", ".aspect", function () {
		toggle(this);
	});

	$avail.on("keydown", ".aspect", function (e) {
		if (e.key === "Enter" || e.key === " " || e.key === "Spacebar") {
			e.preventDefault();
			toggle(this);
		}
	});

	$(".stepper").on("click", ".stepper-btn", function () {
		var delta = parseInt($(this).attr("data-step"), 10);
		$spinner.val(clampSteps((parseInt($spinner.val(), 10) || 1) + delta));
	});

	$spinner.on("change blur", function () {
		$spinner.val(clampSteps($spinner.val()));
	});

	$("#find_connection").on("click", function () {
		run();
	});

	$("#close_results").on("click", closeAllResults);

	$results.on("click", ".result-close", function () {
		dismissCard($(this).closest(".result-card"), { undoable: true, restoreFocus: true });
	});

	$version.on("change", function () {
		version = $version.val();
		closeAllResults();
		reset_aspects();
		syncGribToggle();
	});

	/* ---------- Reset / version switch ---------- */

	function reset_aspects() {
		aspects = $.extend([], version_dictionary[version]["base_aspects"]);
		combinations = $.extend(true, {}, version_dictionary[version]["combinations"]);
		$("#avail, #addons").empty();
		$("#fromSel, #toSel").select2("destroy");
		$(".addon_toggle").prop("checked", false);
		var tier_aspects = [];
		$.each(combinations, function (aspect, value) {
			tier_aspects.push(aspect);
		});
		tier_aspects = tier_aspects.sort(aspectSort);
		aspects = aspects.concat(tier_aspects);
		push_addons(aspects, combinations);
		aspects.forEach(function (aspect) {
			var name = formatAspectName(translate[aspect]);
			$avail.append(
				'<li class="aspect" id="' + escapeHtml(aspect) + '" role="button" tabindex="0" aria-pressed="true" aria-label="' + escapeHtml(name + " (" + aspect + ")") + '">' +
					'<span class="aspect-icon" aria-hidden="true">' +
						'<img class="ico-color" src="aspects/color/' + escapeHtml(translate[aspect]) + '.png" alt="" />' +
						'<img class="ico-mono" src="aspects/mono/' + escapeHtml(translate[aspect]) + '.png" alt="" />' +
					'</span>' +
					'<div>' + escapeHtml(name) + '</div>' +
					'<div class="desc">' + escapeHtml(aspect) + '</div>' +
				'</li>'
			);
		});
		toggle_addons(addon_aspects);
		var ddData = [];
		aspects.forEach(function (aspect) {
			ddData.push({ text: aspect, id: aspect });
		});
		ddData.sort(ddDataSort);
		function format(d) {
			return formatSelectAspect(d.id);
		}
		$("#toSel, #fromSel").select2({
			data: ddData,
			formatResult: format,
			formatSelection: format,
			width: "100%",
			allowClear: false,
			sortResults: function (results, container, query) {
				return results.sort(function (a, b) {
					return translate[a.id].localeCompare(translate[b.id]);
				});
			},
			matcher: function (search, text) {
				return text.toUpperCase().indexOf(search.toUpperCase()) >= 0 || translate[text].toUpperCase().indexOf(search.toUpperCase()) >= 0;
			}
		});
		$("#toSel, #fromSel").select2("val", "air");
		graph = {};
		for (var compound in combinations) {
			connect(compound, combinations[compound][0]);
			connect(compound, combinations[compound][1]);
		}
	}

	updateResultsState();
	reset_aspects();
	syncGribToggle();
});
