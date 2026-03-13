from flask import Flask, request, jsonify
from flask_cors import CORS
from transformers import AutoTokenizer, AutoModelForSequenceClassification
import torch

app = Flask(__name__)
CORS(app)

# Load tokenizer and model
tokenizer = AutoTokenizer.from_pretrained("sadickam/sdgBERT")
model = AutoModelForSequenceClassification.from_pretrained("sadickam/sdgBERT")

# SDG Labels
labels = [
    "SDG 1: No Poverty",
    "SDG 2: Zero Hunger",
    "SDG 3: Good Health and Well-being",
    "SDG 4: Quality Education",
    "SDG 5: Gender Equality",
    "SDG 6: Clean Water and Sanitation",
    "SDG 7: Affordable and Clean Energy",
    "SDG 8: Decent Work and Economic Growth",
    "SDG 9: Industry, Innovation and Infrastructure",
    "SDG 10: Reduced Inequality",
    "SDG 11: Sustainable Cities and Communities",
    "SDG 12: Responsible Consumption and Production",
    "SDG 13: Climate Action",
    "SDG 14: Life Below Water",
    "SDG 15: Life on Land",
    "SDG 16: Peace, Justice and Strong Institutions",
    "SDG 17: Partnerships for the Goals"
]


# SDG 17 keyword scoring
def sdg17_keywords(text):

    keywords = [
        "partnership",
        "collaboration",
        "global cooperation",
        "multi-stakeholder",
        "public-private",
        "ngo",
        "international support",
        "joint initiative"
    ]

    count = sum(1 for word in keywords if word in text.lower())
    score = round(count / len(keywords), 3)

    return score


@app.route("/predict", methods=["POST"])
def predict():

    data = request.get_json()
    text = data.get("text", "")

    if not text:
        return jsonify({"error": "No text provided"}), 400

    inputs = tokenizer(
        text,
        return_tensors="pt",
        truncation=True,
        padding=True,
        max_length=512
    )

    with torch.no_grad():
        outputs = model(**inputs)
        logits = outputs.logits
        probs = torch.sigmoid(logits).squeeze()

    threshold = 0.4
    predictions = []

    for i in range(len(probs)):

        score = float(probs[i])

        if score > threshold:
            predictions.append({
                "sdg": labels[i],
                "score": round(score, 4)
            })

    # Add SDG17 keyword score if not predicted
    if not any("SDG 17" in p["sdg"] for p in predictions):

        keyword_score = sdg17_keywords(text)

        if keyword_score > 0:
            predictions.append({
                "sdg": "SDG 17: Partnerships for the Goals",
                "score": keyword_score
            })

    # Calculate overall confidence
    if len(predictions) > 0:
        confidence = round(sum(p["score"] for p in predictions) / len(predictions), 4)
    else:
        confidence = 0

    return jsonify({
        "predicted_sdgs": predictions,
        "confidence": confidence
    })


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000, debug=True)