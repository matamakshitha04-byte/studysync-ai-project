# StudySync AI – Smart Study Planner
*Plan Smart. Study Better. Achieve More.*

## Run it
**Backend** (Python 3.10+)
```
cd backend
python -m venv venv && source venv/bin/activate   # Windows: venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env          # optional: add GEMINI_API_KEY
python app.py                 # http://localhost:5000
python test_scheduler.py      # scheduler tests
```
**Frontend** (Node 18+)
```
cd frontend
npm install
cp .env.example .env          # optional: Firebase web config
npm run dev                   # http://localhost:5173 (proxies /api to Flask)
```
Both are optional: without `GEMINI_API_KEY` offline tips are used; without Firebase config, data is saved in the browser (localStorage).

## Demo flow
Settings → enter name → My Subjects → *Load demo data* (or add your own) → Study Planner → set hours → **Generate my study plan** → switch Daily/Weekly → Mark done → leave sessions undone and click **Reschedule pending topics** (appears when past sessions are incomplete) → Performance Analytics.

## Scheduler (`backend/scheduler.py`, deterministic, no AI)
Per day it repeatedly picks the pending topic with the highest score: `4×urgency + 2×difficulty + 1.5×importance`, where urgency = `min(5, 14 / days_to_exam)`. A small penalty avoids back-to-back sessions of one subject.
Sessions are 30/45/60 min (Easy/Medium/Hard), breaks are inserted between sessions, and breaks count toward the daily limit. Slots are sequential (no overlap), sessions stop the day before each exam, and topics that do not fit are returned as **unscheduled**.
Adaptive rescheduling replans all pending topics from today with the remaining time.

## Assumptions
Each topic gets one session (length from difficulty). "Importance" is a 1–5 subject-level rating. Google Calendar sync is not included. Firebase config comes from your own project; no credentials are bundled. Set Firestore rules so users can only read/write `students/{their uid}`.
