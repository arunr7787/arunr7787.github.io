// Prepared answers in the browser, for the static site (no server).
// Same rules and data as faq.py / data/faq.json.
(function () {
  var D = window.PROFILE_FAQ;
  if (!D) return;

  function suggestions(ids) {
    var out = [];
    ids.forEach(function (id) {
      D.entries.forEach(function (e) {
        if (e.id === id) out.push(e.question);
      });
    });
    return out;
  }

  function starters() {
    return suggestions(D.starters);
  }

  function normalize(q) {
    var t = String(q || "").toLowerCase().replace(/k8s/g, "kubernetes").replace(/\u2019/g, "'");
    t = t.replace(/[^a-z0-9+#\/.' -]/g, " ");
    t = t.trim().split(/\s+/).join(" ");
    return t.replace(/^[ .']+|[ .']+$/g, "");
  }

  function reply(answer, mode, ids, reason) {
    var next = suggestions(ids);
    return {
      answer: answer,
      mode: mode,
      guardrail: reason || "",
      suggestions: next.length ? next : starters(),
    };
  }

  function fromEntry(entry) {
    var r = reply(entry.answer, "faq", entry.next || []);
    r.faq_id = entry.id;
    return r;
  }

  function bestEntry(text) {
    var best = null;
    var bestScore = 0;
    D.entries.forEach(function (entry) {
      var score = 0;
      entry.match.forEach(function (p) {
        var m = new RegExp(p).exec(text);
        if (m) score += m[0].length;
      });
      if (score > bestScore) {
        best = entry;
        bestScore = score;
      }
    });
    return best;
  }

  function unsafe(question) {
    var q = String(question || "").trim();
    if (new RegExp(D.unsafe.jailbreak.match, "i").test(q)) {
      return { reason: "jailbreak", message: D.unsafe.jailbreak.message };
    }
    var leak = new RegExp(D.unsafe.name_leak, "i").test(q) && q.toLowerCase().indexOf("show") >= 0;
    if (new RegExp(D.unsafe.pii.match, "i").test(q) || leak) {
      return { reason: "pii", message: D.unsafe.pii.message };
    }
    return null;
  }

  function prepared(question) {
    var text = normalize(question);
    var i;
    for (i = 0; i < D.entries.length; i++) {
      if (text === normalize(D.entries[i].question)) return fromEntry(D.entries[i]);
    }
    for (i = 0; i < D.small_talk.length; i++) {
      if (new RegExp("^(?:" + D.small_talk[i].match + ")$").test(text)) {
        return reply(D.small_talk[i].answer, "small_talk", []);
      }
    }
    var m = D.messages;
    if (new RegExp(D.rules.off_topic).test(text)) {
      return reply(m.out_of_scope, "guarded", [], "off_topic");
    }
    var asked = text.replace(new RegExp(D.rules.polite), "");
    var personal = new RegExp(D.rules.personal).test(asked);
    var entry = bestEntry(text);
    if (!personal && new RegExp(D.rules.general).test(asked)) {
      return reply(entry ? m.general : m.out_of_scope, "guarded", entry ? [entry.id] : [], "general");
    }
    if (!personal && (!entry || text.split(" ").length > 4)) {
      return reply(m.out_of_scope, "guarded", [], "off_topic");
    }
    return entry ? fromEntry(entry) : null;
  }

  window.ProfileFaq = {
    greeting: D.messages.greeting,
    starters: starters,
    answer: function (question) {
      var blocked = unsafe(question);
      if (blocked) {
        return {
          answer: blocked.message,
          mode: "guarded",
          guardrail: blocked.reason,
          suggestions: starters().slice(0, 3),
        };
      }
      return prepared(question) || reply(D.messages.not_covered, "unknown", []);
    },
  };
})();
