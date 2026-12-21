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

	function toggle(obj) {
		$(obj).find("img").attr("src", function (i, orig) {
			return (orig.indexOf("color") < 0) ? orig.replace(/mono/, "color") : orig.replace(/color/, "mono");
		});
		$(obj).toggleClass("unavail");
	}

	function toggle_addons(aspect_list) {
		aspect_list.forEach(function (e) {
			var obj = $("#avail #" + e);
			obj.find("img").attr("src", function (i, orig) {
				return orig.replace(/color/, "mono");
			});
			obj.addClass("unavail");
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
		$combination_box.removeClass("is-visible");
	}

	function moveCombinationBox(e) {
		if (!$combination_box.hasClass("is-visible")) return;
		var pad = 12, gap = 16;
		var w = $combination_box.outerWidth(), h = $combination_box.outerHeight();
		var x = e.clientX + gap;
		var y = e.clientY + gap;
		if (x + w > $(window).width() - pad) x = Math.max(pad, e.clientX - w - gap);
		if (y + h > $(window).height() - pad) y = Math.max(pad, e.clientY - h - gap);
		$combination_box.css({ left: x + "px", top: y + "px" });
	}

	$avail.on("mouseenter", ".aspect", function (e) {
		var aspect = $(this).attr("id");
		var combination = combinations[aspect];
		if (!combination || $.inArray(aspect, version_dictionary[version]["base_aspects"]) >= 0) {
			hideCombinationBox();
			return;
		}
		fillCombinationSlot("#left", combination[0]);
		fillCombinationSlot("#right", combination[1]);
		fillCombinationSlot("#equals", aspect);
		$combination_box.addClass("is-visible");
		moveCombinationBox(e);
	});

	$avail.on("mousemove", ".aspect", function (e) {
		moveCombinationBox(e);
	});

	$avail.on("mouseleave", ".aspect", hideCombinationBox);
	$(window).on("scroll blur", hideCombinationBox);

	/* ---------- Results ---------- */

	function updateResultsState() {
		var count = $results.children(".result-card").length;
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
				el.scrollIntoView({ behavior: "smooth", block: "nearest" });
			} catch (err) {
				el.scrollIntoView();
			}
		}
	}

	function run() {
		var from = $fromSel.select2("val");
		var to = $toSel.select2("val");
		var minSteps = clampSteps($spinner.val());
		$spinner.val(minSteps);
		if (!from || !to) return;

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
		var $heading = $("<div class='result-heading'></div>");
		$heading.append($("<div class='result-kicker'></div>").text("Connection"));
		$heading.append($("<h3 class='result-title'></h3>").text(title));
		var $head = $("<header class='result-head'></header>");
		$head.append($heading);
		$head.append($("<button type='button' class='result-close' title='Close' aria-label='Close result'>&times;</button>"));
		$card.append($head);

		if (!path) {
			$card.append($("<p class='result-none'></p>").text("No connection found. Try changing Min. Steps, enabling addons or enabling more aspects."));
			$results.prepend($card);
			updateResultsState();
			scrollResultIntoView($card);
			return;
		}

		var $chain = $("<ol class='result-chain'></ol>");
		var loop_count = 0;
		path.forEach(function (e) {
			loop_count++;
			if (loop_count != 1 && loop_count != path.length) {
				aspect_count[e]++;
				step_count++;
			}
			if (loop_count > 1) {
				$chain.append($("<li class='chain-arrow' aria-hidden='true'>&darr;</li>"));
			}
			var $node = $("<li class='chain-node'></li>");
			$node.append($("<img alt=''>").attr("src", "aspects/color/" + translate[e] + ".png"));
			var $text = $("<div class='chain-text'></div>");
			$text.append($("<div class='chain-name'></div>").text(formatAspectName(translate[e])));
			$text.append($("<div class='chain-desc'></div>").text(e));
			$node.append($text);
			$chain.append($node);
		});
		$card.append($chain);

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
		$card.append($used);

		$results.prepend($card);
		updateResultsState();
		scrollResultIntoView($card);
	}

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
			var obj = $("#avail #" + e);
			obj.find("img").attr("src", function (i, orig) {
				return enable ? orig.replace(/mono/, "color") : orig.replace(/color/, "mono");
			});
			obj.toggleClass("unavail", !enable);
		});
		syncGribToggle();
	});

	$("#sel_all").on("click", function () {
		$avail.find(".aspect").each(function () {
			$(this).find("img").attr("src", function (i, orig) {
				return orig.replace("mono", "color");
			});
			$(this).removeClass("unavail");
		});
		$(".addon_toggle").prop("checked", true);
	});

	$("#desel_all").on("click", function () {
		$avail.find(".aspect").each(function () {
			$(this).find("img").attr("src", function (i, orig) {
				return orig.replace("color", "mono");
			});
			$(this).addClass("unavail");
		});
		$(".addon_toggle").prop("checked", false);
	});

	$avail.on("click", ".aspect", function () {
		toggle(this);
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
		$(this).closest(".result-card").remove();
		updateResultsState();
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
			$avail.append('<li class="aspect" id="' + aspect + '"><img src="aspects/color/' + translate[aspect] + '.png" alt="" /><div>' + formatAspectName(translate[aspect]) + '</div><div class="desc">' + aspect + '</div></li>');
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
