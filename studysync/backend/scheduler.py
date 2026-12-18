"""Deterministic priority-based study scheduler (no AI involved)."""
from datetime import date, timedelta

DUR = {"Easy": 30, "Medium": 45, "Hard": 60}      # minutes per session
WEIGHT = {"Easy": 1, "Medium": 2, "Hard": 3}
START = {"morning": 6 * 60, "afternoon": 13 * 60, "evening": 18 * 60, "night": 20 * 60}


def fmt(m):
    return f"{m // 60:02d}:{m % 60:02d}"


def priority(topic, subj, day):
    """Smart Priority Engine: exam proximity + difficulty + importance (+ pending only)."""
    left = (date.fromisoformat(subj["examDate"]) - day).days
    urgency = min(5.0, 14 / max(left, 1))
    return round(4 * urgency + 2 * WEIGHT[topic["difficulty"]] + 1.5 * subj.get("importance", 3), 2)


def generate(subjects, settings, start=None):
    start = date.fromisoformat(start) if start else date.today()
    budget = int(float(settings.get("hoursPerDay", 3)) * 60)
    brk = int(settings.get("breakMin", 10))
    begin = START.get(settings.get("timing", "evening"), 18 * 60)
    queue, unscheduled = [], []
    for s in subjects:
        for t in s.get("topics", []):
            if t.get("done"):
                continue
            exam = s.get("examDate")
            if not exam or date.fromisoformat(exam) <= start:
                unscheduled.append({"topicId": t["id"], "subject": s["name"], "topic": t["name"],
                                    "reason": "Exam date missing or already passed"})
            else:
                queue.append((s, t))
    if not queue:
        return {"sessions": [], "unscheduled": unscheduled}
    last_day = max(date.fromisoformat(s["examDate"]) for s, _ in queue) - timedelta(days=1)
    sessions, day = [], start
    while day <= last_day and queue and (day - start).days < 90:
        cursor, used, prev = begin, 0, None
        while True:
            gap = brk if prev else 0
            ok = [(s, t) for s, t in queue if date.fromisoformat(s["examDate"]) > day
                  and used + gap + DUR[t["difficulty"]] <= budget]
            if not ok:
                break
            s, t = max(ok, key=lambda x: priority(x[1], x[0], day) - (2 if x[0]["id"] == prev else 0))
            if gap:
                sessions.append({"type": "break", "date": day.isoformat(), "start": fmt(cursor),
                                 "end": fmt(cursor + gap)})
                cursor += gap
            d = DUR[t["difficulty"]]
            sessions.append({"type": "study", "id": f"{t['id']}-{day.isoformat()}", "topicId": t["id"],
                             "subjectId": s["id"], "subject": s["name"], "topic": t["name"],
                             "difficulty": t["difficulty"], "date": day.isoformat(),
                             "start": fmt(cursor), "end": fmt(cursor + d),
                             "priority": priority(t, s, day)})
            cursor += d
            used += gap + d
            prev = s["id"]
            queue.remove((s, t))
        day += timedelta(days=1)
    for s, t in queue:
        unscheduled.append({"topicId": t["id"], "subject": s["name"], "topic": t["name"],
                            "reason": "Not enough study time before the exam"})
    return {"sessions": sessions, "unscheduled": unscheduled}
