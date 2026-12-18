import os
from dotenv import load_dotenv
from flask import Flask, jsonify, request
from flask_cors import CORS
from scheduler import generate

load_dotenv(override=True)
app = Flask(__name__)
CORS(app)


def fallback_tips(summary):
    tips = []
    exams = sorted(summary.get("exams", []), key=lambda e: e["days"])
    if exams:
        tips.append(f"Your nearest exam is {exams[0]['subject']} in {exams[0]['days']} day(s). Start there.")
    if summary.get("hard"):
        tips.append(f"{summary['hard']} hard topic(s) are pending. Study them early in the day while you are fresh.")
    tips.append("Use 45-minute sessions with a 10-minute break and revise yesterday's topic for 5 minutes first.")
    if summary.get("pending", 0) == 0:
        tips = ["All topics are complete. Spend your time on past papers and revision."]
    return tips


def ask_gemini(prompt):
    key = os.getenv("GEMINI_API_KEY")
    if not key:
        return None
    try:
        from google import genai
        client = genai.Client(api_key=key)
        model = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite")
        response = client.models.generate_content(
            model=model,
            contents=prompt,
        )
        return response.text
    except Exception as e:
        app.logger.exception("Gemini API error")
        return None

@app.get("/api/health")
def health():
    return jsonify(ok=True, gemini=bool(os.getenv("GEMINI_API_KEY")))


@app.post("/api/schedule")
def schedule():
    d = request.get_json(silent=True) or {}
    subjects = d.get("subjects", [])
    if not subjects:
        return jsonify(error="Add at least one subject with topics first."), 400
    try:
        return jsonify(generate(subjects, d.get("settings", {}), d.get("startDate")))
    except (KeyError, ValueError) as e:
        return jsonify(error=f"Invalid data: {e}"), 400


@app.post("/api/ai")
def ai():
    d = request.get_json(silent=True) or {}
    summary, q = d.get("summary", {}), (d.get("question") or "").strip()
    prompt = ("You are a concise, encouraging study coach. Student data: "
              f"{summary}. " + (f"Question: {q}" if q else "Give 3 short, specific study tips."))
    text = ask_gemini(prompt)
    if text:
        return jsonify(text=text, source="gemini")
    if q:
        return jsonify(text="Gemini is not available right now. Tip: " + fallback_tips(summary)[0], source="local")
    return jsonify(text="\n".join(fallback_tips(summary)), source="local")


if __name__ == "__main__":
    app.run(port=5000, debug=True)
