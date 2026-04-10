"""Parser for Reddit threads (r/studyabroad, r/erasmus, r/IWantOut).

Extracts structured StudentExperience data from Reddit JSON API.
"""

from __future__ import annotations

import logging
import re
from dataclasses import dataclass, field, asdict
from typing import Any, Dict, List, Optional

from bs4 import BeautifulSoup

logger = logging.getLogger(__name__)


@dataclass
class StudentExperience:
    """Structured student experience from a Reddit thread."""
    title: str = ""
    body: str = ""
    subreddit: str = ""
    author: str = ""
    score: int = 0
    num_comments: int = 0
    created_utc: float = 0.0
    permalink: str = ""
    top_comments: List[Dict[str, Any]] = field(default_factory=list)
    destinations_mentioned: List[str] = field(default_factory=list)
    sentiment: str = ""
    key_themes: List[str] = field(default_factory=list)
    url: str = ""
    source: str = "reddit"

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


# Common study abroad destinations for entity extraction
_DESTINATIONS = [
    "Paris", "Berlin", "Barcelona", "Madrid", "Rome", "London", "Tokyo",
    "Seoul", "Sydney", "Amsterdam", "Stockholm", "Copenhagen", "Oslo",
    "Lisbon", "Prague", "Vienna", "Dublin", "Zurich", "Singapore",
    "Beijing", "Shanghai", "Buenos Aires", "Mexico City", "Toronto",
    "Vancouver", "Melbourne", "Florence", "Munich", "Kyoto", "Osaka",
    "Edinburgh", "Milan", "Seville", "Lyon", "Budapest", "Warsaw",
    "Krakow", "Athens", "Istanbul", "Bangkok", "Taipei", "Hong Kong",
    "Auckland", "Cape Town", "Santiago", "Bogota", "Lima", "Quito",
    "San Jose", "Montevideo", "Reykjavik", "Tallinn", "Riga",
    "France", "Germany", "Spain", "Italy", "UK", "Japan", "South Korea",
    "Australia", "Netherlands", "Sweden", "Denmark", "Norway", "Portugal",
    "Czech Republic", "Austria", "Ireland", "Switzerland", "China",
    "Brazil", "Mexico", "Argentina", "New Zealand", "Thailand", "India",
    "Canada", "Turkey", "Greece", "Poland", "Hungary", "Belgium",
]

_THEME_KEYWORDS = {
    "housing": ["apartment", "dorm", "housing", "rent", "flat", "roommate", "accommodation"],
    "cost": ["budget", "expensive", "cheap", "cost", "afford", "money", "price", "salary"],
    "visa": ["visa", "immigration", "permit", "residence", "passport", "embassy", "consulate"],
    "academics": ["university", "classes", "credits", "professor", "lecture", "exam", "gpa", "transcript"],
    "language": ["language", "speak", "fluent", "immersion", "english", "local language"],
    "social": ["friends", "social", "nightlife", "bars", "clubs", "dating", "lonely", "homesick"],
    "safety": ["safe", "safety", "crime", "dangerous", "scam", "theft", "pickpocket"],
    "food": ["food", "restaurant", "cooking", "grocery", "cuisine", "eat"],
    "transport": ["metro", "bus", "train", "transport", "commute", "bike", "cycling"],
    "culture": ["culture", "shock", "tradition", "festival", "museum", "art", "history"],
    "weather": ["weather", "cold", "warm", "rain", "snow", "summer", "winter", "climate"],
    "healthcare": ["health", "doctor", "hospital", "insurance", "sick", "pharmacy"],
}


def parse_reddit_json(data: Dict[str, Any], url: str) -> List[StudentExperience]:
    """Parse Reddit JSON API response into structured experiences.

    Reddit JSON format: append .json to a subreddit or thread URL.
    Subreddit listing: [{"data": {"children": [...]}}]
    Thread: [{"data": {"children": [post]}}, {"data": {"children": [comments]}}]
    """
    experiences = []

    if isinstance(data, list) and len(data) >= 1:
        # Could be a thread (2 items) or listing (1 item)
        if len(data) >= 2:
            # Single thread with comments
            exp = _parse_thread(data, url)
            if exp:
                experiences.append(exp)
        else:
            # Subreddit listing
            listing = data[0].get("data", {}).get("children", [])
            for item in listing:
                if item.get("kind") == "t3":
                    exp = _parse_listing_post(item.get("data", {}), url)
                    if exp:
                        experiences.append(exp)
    elif isinstance(data, dict):
        # Direct listing response
        children = data.get("data", {}).get("children", [])
        for item in children:
            if item.get("kind") == "t3":
                exp = _parse_listing_post(item.get("data", {}), url)
                if exp:
                    experiences.append(exp)

    logger.info("Parsed %d student experiences from %s", len(experiences), url)
    return experiences


def parse_reddit_html(html: str, url: str) -> List[StudentExperience]:
    """Parse Reddit HTML (fallback when JSON is unavailable)."""
    soup = BeautifulSoup(html, "html.parser")
    experiences = []

    # Old Reddit structure
    posts = soup.select(".thing.link, .Post, article, [data-testid='post-container']")
    for post in posts[:25]:
        exp = StudentExperience(url=url)

        title_el = post.select_one("a.title, h3, [data-testid='post-title']")
        exp.title = _clean_text(title_el)

        body_el = post.select_one(".md, .RichTextJSON-root, [data-testid='post-content']")
        exp.body = _clean_text(body_el)[:2000]

        score_el = post.select_one(".score, [data-testid='post-score']")
        if score_el:
            score_text = _clean_text(score_el)
            try:
                exp.score = int(re.sub(r"[^\d-]", "", score_text) or "0")
            except ValueError:
                pass

        # Extract subreddit from URL
        sub_match = re.search(r"r/(\w+)", url)
        if sub_match:
            exp.subreddit = sub_match.group(1)

        exp.destinations_mentioned = _extract_destinations(exp.title + " " + exp.body)
        exp.key_themes = _extract_themes(exp.title + " " + exp.body)
        exp.sentiment = _estimate_sentiment(exp.title + " " + exp.body)

        if exp.title:
            experiences.append(exp)

    return experiences


def _parse_thread(data: List[Dict], url: str) -> Optional[StudentExperience]:
    """Parse a single Reddit thread with comments."""
    post_data = data[0].get("data", {}).get("children", [{}])[0].get("data", {})
    if not post_data:
        return None

    exp = StudentExperience(url=url, source="reddit")
    exp.title = post_data.get("title", "")
    exp.body = post_data.get("selftext", "")[:3000]
    exp.subreddit = post_data.get("subreddit", "")
    exp.author = post_data.get("author", "")
    exp.score = post_data.get("score", 0)
    exp.num_comments = post_data.get("num_comments", 0)
    exp.created_utc = post_data.get("created_utc", 0)
    exp.permalink = "https://www.reddit.com" + post_data.get("permalink", "")

    # Parse top comments (sorted by score)
    if len(data) >= 2:
        comments_data = data[1].get("data", {}).get("children", [])
        comments = []
        for c in comments_data:
            if c.get("kind") != "t1":
                continue
            cd = c.get("data", {})
            comments.append({
                "author": cd.get("author", ""),
                "body": cd.get("body", "")[:1000],
                "score": cd.get("score", 0),
                "created_utc": cd.get("created_utc", 0),
            })
        # Sort by score and take top 10
        comments.sort(key=lambda x: x["score"], reverse=True)
        exp.top_comments = comments[:10]

    full_text = exp.title + " " + exp.body + " " + " ".join(c.get("body", "") for c in exp.top_comments)
    exp.destinations_mentioned = _extract_destinations(full_text)
    exp.key_themes = _extract_themes(full_text)
    exp.sentiment = _estimate_sentiment(full_text)

    return exp


def _parse_listing_post(post_data: Dict[str, Any], url: str) -> Optional[StudentExperience]:
    """Parse a post from a subreddit listing."""
    if not post_data.get("title"):
        return None

    exp = StudentExperience(url=url, source="reddit")
    exp.title = post_data.get("title", "")
    exp.body = post_data.get("selftext", "")[:2000]
    exp.subreddit = post_data.get("subreddit", "")
    exp.author = post_data.get("author", "")
    exp.score = post_data.get("score", 0)
    exp.num_comments = post_data.get("num_comments", 0)
    exp.created_utc = post_data.get("created_utc", 0)
    exp.permalink = "https://www.reddit.com" + post_data.get("permalink", "")

    full_text = exp.title + " " + exp.body
    exp.destinations_mentioned = _extract_destinations(full_text)
    exp.key_themes = _extract_themes(full_text)
    exp.sentiment = _estimate_sentiment(full_text)

    return exp


def _extract_destinations(text: str) -> List[str]:
    """Find mentioned destinations in text."""
    found = []
    for dest in _DESTINATIONS:
        if re.search(r"\b" + re.escape(dest) + r"\b", text, re.IGNORECASE):
            found.append(dest)
    return found


def _extract_themes(text: str) -> List[str]:
    """Identify key discussion themes from text."""
    text_lower = text.lower()
    themes = []
    for theme, keywords in _THEME_KEYWORDS.items():
        if any(kw in text_lower for kw in keywords):
            themes.append(theme)
    return themes


def _estimate_sentiment(text: str) -> str:
    """Simple rule-based sentiment estimation."""
    text_lower = text.lower()

    positive_words = [
        "amazing", "love", "loved", "great", "best", "wonderful", "fantastic",
        "recommend", "beautiful", "incredible", "awesome", "perfect", "enjoy",
        "friendly", "safe", "affordable", "worth it", "life-changing",
    ]
    negative_words = [
        "terrible", "awful", "hate", "worst", "horrible", "expensive",
        "dangerous", "scam", "avoid", "regret", "disappointing", "lonely",
        "difficult", "frustrating", "overrated", "unsafe",
    ]

    pos_count = sum(1 for w in positive_words if w in text_lower)
    neg_count = sum(1 for w in negative_words if w in text_lower)

    if pos_count > neg_count + 2:
        return "positive"
    elif neg_count > pos_count + 2:
        return "negative"
    elif pos_count > neg_count:
        return "mostly_positive"
    elif neg_count > pos_count:
        return "mostly_negative"
    return "neutral"


def _clean_text(el) -> str:
    if el is None:
        return ""
    return re.sub(r"\s+", " ", el.get_text(strip=True))
