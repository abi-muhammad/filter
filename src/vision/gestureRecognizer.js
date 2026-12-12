function dist(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

function toScreenLandmarks(landmarks, mirrored) {
  if (!mirrored) return landmarks;
  return landmarks.map((lm) => ({
    x: 1 - lm.x,
    y: lm.y,
    z: lm.z,
  }));
}

function analyzeHand(lm) {
  const wrist = lm[0];
  const palmSize = Math.max(dist(wrist, lm[9]), 0.04);

  const isExtended = (tipIdx, pipIdx, mcpIdx) => {
    const tipDist = dist(wrist, lm[tipIdx]);
    const pipDist = dist(wrist, lm[pipIdx]);
    const mcpDist = dist(wrist, lm[mcpIdx]);
    return tipDist > pipDist * 1.07 && tipDist > mcpDist + 0.16 * palmSize;
  };

  const isCurled = (tipIdx, pipIdx) => {
    const tipDist = dist(wrist, lm[tipIdx]);
    const pipDist = dist(wrist, lm[pipIdx]);
    return tipDist < pipDist * 1.04 || tipDist < palmSize * 1.05;
  };

  const indexExt = isExtended(8, 6, 5);
  const middleExt = isExtended(12, 10, 9);
  const ringExt = isExtended(16, 14, 13);
  const pinkyExt = isExtended(20, 18, 17);

  const indexCurled = isCurled(8, 6);
  const middleCurled = isCurled(12, 10);
  const ringCurled = isCurled(16, 14);
  const pinkyCurled = isCurled(20, 18);

  const thumbOut =
    dist(lm[4], lm[5]) > 0.55 * palmSize &&
    dist(lm[4], lm[2]) > 0.45 * palmSize;

  const dyThumb = lm[4].y - lm[2].y;
  const dxThumb = Math.abs(lm[4].x - lm[2].x);

  const fourCurled = indexCurled && middleCurled && ringCurled && pinkyCurled;

  let pose = 'unknown';

  if (
    thumbOut &&
    fourCurled &&
    dyThumb < -0.32 * palmSize &&
    Math.abs(dyThumb) > dxThumb * 0.65
  ) {
    pose = 'thumbs_up';
  } else if (
    thumbOut &&
    fourCurled &&
    dyThumb > 0.32 * palmSize &&
    Math.abs(dyThumb) > dxThumb * 0.65
  ) {
    pose = 'thumbs_down';
  } else if (
    indexExt &&
    pinkyExt &&
    middleCurled &&
    ringCurled &&
    lm[8].y < lm[5].y + 0.15 * palmSize &&
    lm[20].y < lm[17].y + 0.15 * palmSize
  ) {
    pose = 'rock_on';
  } else if (
    indexExt &&
    middleExt &&
    ringCurled &&
    pinkyCurled &&
    dist(lm[8], lm[12]) > 0.26 * palmSize &&
    lm[8].y < lm[5].y + 0.1 * palmSize &&
    lm[12].y < lm[9].y + 0.1 * palmSize
  ) {
    pose = 'peace';
  }

  return {
    lm,
    palmSize,
    pose,
    center: {
      x: (lm[0].x + lm[9].x) * 0.5,
      y: (lm[0].y + lm[9].y) * 0.5,
    },
  };
}

function detectHeartHands(h1, h2) {
  const avgPalm = (h1.palmSize + h2.palmSize) * 0.5;
  const indexDist = dist(h1.lm[8], h2.lm[8]);
  const thumbDist = dist(h1.lm[4], h2.lm[4]);
  const avgIndexY = (h1.lm[8].y + h2.lm[8].y) * 0.5;
  const avgThumbY = (h1.lm[4].y + h2.lm[4].y) * 0.5;
  const wristSeparation = Math.abs(h1.lm[0].x - h2.lm[0].x);

  const isHeart =
    indexDist < avgPalm * 0.95 &&
    thumbDist < avgPalm * 0.95 &&
    avgIndexY < avgThumbY - avgPalm * 0.1 &&
    wristSeparation > avgPalm * 0.55;

  if (!isHeart) return null;

  const anchor = {
    x: (h1.lm[8].x + h2.lm[8].x + h1.lm[4].x + h2.lm[4].x) * 0.25,
    y: (h1.lm[8].y + h2.lm[8].y + h1.lm[4].y + h2.lm[4].y) * 0.25,
  };

  return { gesture: 'hearts', anchor };
}

export const GESTURE_LABELS = {
  rain: 'Hujan Badai (2 Jempol Turun)',
  hearts: 'Hati Melayang (Tangan Hati)',
  lasers: 'Sinar Laser (2 Tangan Rock-On)',
  fireworks: 'Kembang Api (2 Jempol Naik)',
  confetti: 'Konfeti (2 Peace)',
  balloons: 'Balon (1 Peace)',
  thumbs_up: 'Jempol Naik',
  thumbs_down: 'Jempol Turun',
};

export class GestureRecognizer {
  constructor() {
    this.holdMs = 450;
    this.graceMs = 140;
    this.cooldownMs = 2200;

    this.candidate = null;
    this.candidateStart = 0;
    this.lastSeenTime = 0;
    this.lastAnchor = { x: 0.5, y: 0.5 };

    this.lastTriggeredGesture = null;
    this.lastTriggerTime = 0;
  }

  classify(rawHands, mirrored = true) {
    if (!rawHands || rawHands.length === 0) {
      return { gesture: null, anchor: null, screenHands: [] };
    }

    const screenHands = rawHands.map((lm) => toScreenLandmarks(lm, mirrored));
    const analyzed = screenHands.map(analyzeHand);

    // 1. Evaluate two-hand gestures first
    if (analyzed.length >= 2) {
      const [h1, h2] = analyzed;

      const heart = detectHeartHands(h1, h2);
      if (heart) {
        return { gesture: heart.gesture, anchor: heart.anchor, screenHands };
      }

      if (h1.pose === 'thumbs_down' && h2.pose === 'thumbs_down') {
        return {
          gesture: 'rain',
          anchor: { x: 0.5, y: 0.14 },
          screenHands,
        };
      }

      if (h1.pose === 'rock_on' && h2.pose === 'rock_on') {
        return {
          gesture: 'lasers',
          anchor: { x: 0.5, y: 0.54 },
          screenHands,
        };
      }

      if (h1.pose === 'thumbs_up' && h2.pose === 'thumbs_up') {
        return {
          gesture: 'fireworks',
          anchor: { x: 0.5, y: 0.35 },
          screenHands,
        };
      }

      if (h1.pose === 'peace' && h2.pose === 'peace') {
        return {
          gesture: 'confetti',
          anchor: { x: 0.5, y: 0.25 },
          screenHands,
        };
      }
    }

    // 2. Fallback to single-hand gestures
    for (const hand of analyzed) {
      if (hand.pose === 'thumbs_up') {
        return {
          gesture: 'thumbs_up',
          anchor: {
            x: hand.center.x,
            y: Math.max(0.18, hand.lm[4].y - 0.08),
          },
          screenHands,
        };
      }
      if (hand.pose === 'thumbs_down') {
        return {
          gesture: 'thumbs_down',
          anchor: {
            x: hand.center.x,
            y: Math.max(0.18, hand.lm[2].y - 0.08),
          },
          screenHands,
        };
      }
      if (hand.pose === 'peace') {
        return {
          gesture: 'balloons',
          anchor: hand.center,
          screenHands,
        };
      }
    }

    return { gesture: null, anchor: null, screenHands };
  }

  update(rawHands, nowMs, mirrored = true) {
    const { gesture, anchor, screenHands } = this.classify(rawHands, mirrored);

    if (gesture) {
      this.lastAnchor = anchor || this.lastAnchor;
      if (this.candidate !== gesture) {
        this.candidate = gesture;
        this.candidateStart = nowMs;
      }
      this.lastSeenTime = nowMs;
    } else if (this.candidate && nowMs - this.lastSeenTime > this.graceMs) {
      this.candidate = null;
      this.candidateStart = 0;
    }

    let progress = 0;
    let triggered = null;

    if (this.candidate) {
      const held = nowMs - this.candidateStart;
      const inSameCooldown =
        this.candidate === this.lastTriggeredGesture &&
        nowMs - this.lastTriggerTime < this.cooldownMs;

      if (inSameCooldown) {
        progress = 0;
      } else {
        progress = Math.min(1, Math.max(0, held / this.holdMs));
        if (held >= this.holdMs) {
          triggered = {
            type: this.candidate,
            anchor: this.lastAnchor,
          };
          this.lastTriggeredGesture = this.candidate;
          this.lastTriggerTime = nowMs;
          this.candidate = null;
          this.candidateStart = 0;
          progress = 1;
        }
      }
    }

    return {
      rawGesture: gesture,
      candidate: this.candidate,
      progress,
      triggered,
      anchor: this.lastAnchor,
      screenHands,
    };
  }
}
