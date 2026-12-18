from datetime import date, timedelta
from scheduler import generate
d = lambda n: (date.today() + timedelta(days=n)).isoformat()
subs = [{"id": "m", "name": "Math", "examDate": d(5), "importance": 5, "topics": [
            {"id": "m1", "name": "Calculus", "difficulty": "Hard"}, {"id": "m2", "name": "Algebra", "difficulty": "Easy"}]},
        {"id": "p", "name": "Physics", "examDate": d(10), "importance": 3, "topics": [
            {"id": "p1", "name": "Optics", "difficulty": "Medium"}, {"id": "p2", "name": "Done", "difficulty": "Easy", "done": True}]}]
r = generate(subs, {"hoursPerDay": 2, "timing": "morning"})
st = [s for s in r["sessions"] if s["type"] == "study"]
assert {s["topicId"] for s in st} == {"m1", "m2", "p1"}                      # pending only
assert all(s["date"] < d(5) for s in st if s["subjectId"] == "m")            # before exam
for day in {s["date"] for s in r["sessions"]}:
    xs = sorted((s["start"], s["end"]) for s in r["sessions"] if s["date"] == day)
    assert all(a[1] <= b[0] for a, b in zip(xs, xs[1:]))                     # no overlap
    h, m = map(int, xs[0][0].split(":")); e = xs[-1][1].split(":")
    assert (int(e[0]) * 60 + int(e[1])) - (h * 60 + m) <= 120                # fits hours
assert st[0]["topicId"] == "m1"                                              # hard + near exam first
tight = generate(subs, {"hoursPerDay": 0.5}, d(3))                           # only 2 days left for Math
assert tight["unscheduled"], "insufficient time must be reported"
print("scheduler tests passed:", len(st), "sessions;", len(tight["unscheduled"]), "unscheduled when tight")
