(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CI = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const questions = [
    '코칭 세션 동안 코칭 순간순간에 몰입하고 있다.',
    '고객과 대화 중 코치의 생각이나 판단 없이 고객에게 온전히 집중하고 있다.',
    '코칭 과정에서 개방적이고 진정성 있게 고객과 소통하고 있다.',
    '코칭 과정에서 고객의 현재 성과보다 성장 및 발전 가능성에 집중한다.',
    '새로운 도전이나 실패를 학습 기회로 여긴다.',
    '타인의 피드백을 발전 기회로 삼는다.',
    '고객의 감정과 필요를 깊이 이해하고 공감한다.',
    '코칭 관계에서 고객이 편안하고 안전하다고 느낄 수 있도록 한다.',
    '고객이 자신의 감정과 생각을 솔직히 표현할 수 있도록 신뢰관계를 구축한다.',
    '고객의 말 속 의미와 감정을 깊이 이해한다.',
    '비언어적 신호까지 주의 깊게 관찰한다.',
    '고객이 많이 이야기할 수 있도록 열린 질문을 사용한다.',
    '자신의 강점과 약점을 인식하고 이를 코칭 과정에 활용한다.',
    '자신의 코칭 방식이 고객에게 미치는 영향을 성찰한다.',
    '고객의 반응이나 감정을 민감하게 알아차린다.',
    '고객의 목표 설정 시 가치관과 열망을 고려한다.',
    '고객이 목표를 달성하도록 지속적으로 지원하고 동기부여한다.',
    '고객과 협력적이고 평등한 관계를 형성한다.',
    '고객의 발전을 위해 새로운 것을 제안하고 지원한다.',
    '자신의 코칭 스킬을 발전시키기 위해 새로운 기법이나 방법을 배운다.',
    '코칭을 통해 자신과 고객 모두에게 학습 기회를 제공한다.'
  ];

  const domains = ['프레즌스', '마인드셋', '신뢰', '경청', '알아차림', '파트너십', '성장'];
  const english = ['Presence', 'Mindset', 'Trust', 'Listening', 'Awareness', 'Partnership', 'Growth'];
  const labels = ['매우 그렇지 않다', '그렇지 않다', '보통이다', '그렇다', '매우 그렇다'];

  function asScore(value, coerce) {
    let v = value;
    if (coerce && typeof v === 'string' && v.trim() !== '') v = Number(v);
    return Number.isInteger(v) && v >= 1 && v <= 5 ? v : null;
  }

  function clean(answers, coerce) {
    if (!Array.isArray(answers) || answers.length !== 21) return Array(21).fill(null);
    return answers.map(v => asScore(v, coerce));
  }

  function complete(answers) {
    return Array.isArray(answers) && answers.length === 21 && answers.every(v => Number.isInteger(v) && v >= 1 && v <= 5);
  }

  function domainScores(answers) {
    return domains.map((_, i) => answers.slice(i * 3, i * 3 + 3).reduce((sum, v) => sum + (v || 0), 0));
  }

  function totalScore(answers) {
    return domainScores(answers).reduce((sum, v) => sum + v, 0);
  }

  function deltaText(value) {
    return value > 0 ? '+' + value : String(value);
  }

  function validDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const [y, m, d] = value.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
  }

  function seoulToday(now) {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Seoul',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(now instanceof Date ? now : new Date());
  }

  function isoToSeoulDate(iso) {
    const time = Date.parse(iso);
    if (Number.isNaN(time)) return null;
    return seoulToday(new Date(time));
  }

  function formatKoreanDate(value) {
    if (!validDate(value)) return '날짜 미기록';
    const [y, m, d] = value.split('-').map(Number);
    return y + '년 ' + m + '월 ' + d + '일';
  }

  function averageText(score, count) {
    return (score / count).toFixed(2);
  }

  function rankPriority(item) {
    const drop = item.delta !== null && item.delta < 0 ? -item.delta : 0;
    const declined = drop > 0;
    let tier;
    if (drop >= 2 || (declined && item.score <= 11)) tier = 1;
    else if (item.score <= 9) tier = 2;
    else if (item.score <= 11) tier = 3;
    else if (declined) tier = 4;
    else tier = 5;
    const sort = tier === 1 ? drop * 20 + (15 - item.score) : tier === 4 ? drop : 15 - item.score;
    return { tier, sort };
  }

  function profileRows(latest, previous) {
    return domains.map((name, index) => ({
      name,
      index,
      score: latest[index],
      prev: previous ? previous[index] : null,
      delta: previous ? latest[index] - previous[index] : null
    }));
  }

  function prioritize(latestScores, previousScores) {
    const rows = profileRows(latestScores, previousScores);
    const ranked = rows.slice().sort((a, b) => {
      const ra = rankPriority(a);
      const rb = rankPriority(b);
      if (ra.tier !== rb.tier) return ra.tier - rb.tier;
      if (ra.sort !== rb.sort) return rb.sort - ra.sort;
      return a.index - b.index;
    });
    const selected = [];
    ranked.forEach(item => {
      if (selected.length >= 3) return;
      const tier = rankPriority(item).tier;
      if (selected.length === 0) {
        selected.push(item);
        return;
      }
      if (tier >= 4 && selected.some(s => rankPriority(s).tier <= 3)) return;
      if (tier === 5) return;
      selected.push(item);
    });
    return selected;
  }

  function priorityReason(item, all) {
    const sameScore = all.every(row => row.score === item.score);
    const noDrop = all.every(row => row.delta === null || row.delta >= 0);
    const allSteadyHigh = noDrop && all.every(row => row.score >= 12);
    if (sameScore && allSteadyHigh && item.index === 0) {
      return '일곱 영역 점수가 같습니다. 차이로 순서를 정할 수 없어, 코칭에서 함께 머무는 힘의 바탕이 되는 프레즌스를 심화 연습의 예시로 두었습니다. 다른 영역으로 바꾸어 연습해도 됩니다.';
    }
    const sentences = [];
    const min = Math.min.apply(null, all.map(row => row.score));
    if (item.score === min && item.score < 15) {
      const tied = all.filter(row => row.score === min).length;
      sentences.push(tied === 1
        ? '일곱 영역 가운데 이번 점수가 가장 낮습니다 (' + item.score + '/15점).'
        : '이번 점수가 가장 낮은 축에 있습니다 (' + item.score + '/15점).');
    }
    if (item.delta !== null && item.delta < 0) {
      sentences.push('1회차 ' + item.prev + '점에서 2회차 ' + item.score + '점으로 ' + (-item.delta) + '점 낮아졌습니다.');
    } else if (item.delta !== null && item.delta > 0 && item.score === min) {
      sentences.push('1회차보다 ' + item.delta + '점 높아졌지만, 이번 결과 안에서는 아직 점수가 낮은 쪽입니다.');
    }
    if (!(item.delta < 0) && item.score >= 12) {
      sentences.push('이 영역 평균은 ' + averageText(item.score, 3) + "으로, 응답 척도의 '그렇다'에 가깝거나 그보다 높습니다. 등급이 아니라, 상대적으로 더 다듬어 볼 심화 연습입니다.");
    }
    if (allSteadyHigh && !sameScore) {
      sentences.unshift('일곱 영역이 모두 척도의 ‘그렇다’에 가깝거나 그보다 높습니다. 고칠 곳을 정한 것이 아니라, 그중 점수가 낮은 곳을 심화 연습으로 골랐습니다.');
    }
    if (!sentences.length) {
      sentences.push('이번 점수는 ' + item.score + '/15점입니다. 이번 응답 안에서 먼저 연습할 곳으로 골랐습니다.');
    }
    return sentences.join(' ');
  }

  function changeGroups(scoresA, scoresB) {
    const rows = domains.map((name, index) => ({
      name,
      index,
      a: scoresA[index],
      b: scoresB[index],
      delta: scoresB[index] - scoresA[index]
    }));
    const byIndex = (a, b) => a.index - b.index;
    const improved = rows.filter(row => row.delta > 0).sort((a, b) => b.delta - a.delta || byIndex(a, b));
    const declined = rows.filter(row => row.delta < 0).sort((a, b) => a.delta - b.delta || byIndex(a, b));
    const stayed = rows.filter(row => row.delta === 0).sort(byIndex);
    return { improved, declined, stayed };
  }

  function totalChangeSentence(totalA, totalB) {
    const delta = totalB - totalA;
    if (delta > 0) return '총점은 ' + totalA + '점에서 ' + totalB + '점으로 ' + delta + '점 높아졌습니다.';
    if (delta < 0) return '총점은 ' + totalA + '점에서 ' + totalB + '점으로 ' + (-delta) + '점 낮아졌습니다.';
    return '총점은 ' + totalA + '점으로 두 회차가 같습니다.';
  }

  function parseImport(text) {
    let data;
    try {
      data = JSON.parse(text);
    } catch (error) {
      return { error: 'JSON 형식이 아닙니다. 이 앱에서 복사하거나 저장한 내용을 그대로 넣어 주세요.' };
    }
    const list = Array.isArray(data) ? data
      : data && Array.isArray(data.sessions) ? data.sessions
      : data && data.session ? [data.session]
      : data && data.answers ? [data]
      : null;
    if (!list) return { error: '회차 정보를 찾을 수 없습니다. 앱에서 내보낸 JSON인지 확인해 주세요.' };
    if (!list.length) return { error: '가져올 회차가 없습니다.' };
    const sessions = [];
    for (let i = 0; i < list.length; i += 1) {
      const item = list[i] || {};
      const answers = clean(item.answers, true);
      if (!complete(answers)) {
        return { error: (i + 1) + '번째 회차에 21개 문항의 1~5점 응답이 모두 있어야 합니다.' };
      }
      const label = String(item.label == null ? '' : item.label).trim().slice(0, 40);
      const date = validDate(item.date) ? item.date : null;
      const completedAt = typeof item.completedAt === 'string' && !Number.isNaN(Date.parse(item.completedAt))
        ? item.completedAt
        : null;
      sessions.push({ label, date, completedAt, answers });
    }
    return { sessions };
  }

  function exportBundle(sessions, now) {
    return {
      app: 'coaching-intelligence',
      version: 1,
      exportedAt: (now instanceof Date ? now : new Date()).toISOString(),
      note: '코칭지능 진단 회차. 앱의 가져오기에 붙여 넣거나 JSON 파일로 열 수 있습니다. 저작권 © 김유천(2025)',
      sessions: sessions.map(session => {
        const sums = domainScores(session.answers);
        return {
          label: session.label || '',
          date: session.date,
          completedAt: session.completedAt,
          answers: session.answers.slice(),
          scores: {
            domains: domains.map((name, index) => ({ name, score: sums[index], max: 15 })),
            total: sums.reduce((sum, value) => sum + value, 0),
            max: 105
          }
        };
      })
    };
  }

  function fromLegacy(v2, v1, today) {
    const fallbackDate = validDate(today) ? today : seoulToday();
    const sessions = [];
    let draftAnswers = Array(21).fill(null);
    if (v2 && Array.isArray(v2.rounds)) {
      v2.rounds.forEach((round, index) => {
        const answers = clean(round && round.answers);
        if (!complete(answers)) return;
        sessions.push({
          label: (index + 1) + '회차',
          date: isoToSeoulDate(round.completedAt) || fallbackDate,
          completedAt: typeof round.completedAt === 'string' ? round.completedAt : new Date().toISOString(),
          answers
        });
      });
      const partials = v2.rounds.map((round, index) => ({ index, answers: clean(round && round.answers) }))
        .filter(item => item.answers.some(value => value !== null) && !complete(item.answers));
      const active = v2.active === 1 ? 1 : 0;
      const chosen = partials.find(item => item.index === active) || partials[0];
      if (chosen) draftAnswers = chosen.answers;
    } else if (v1) {
      const answers = clean(v1);
      if (complete(answers)) {
        sessions.push({
          label: '1회차',
          date: fallbackDate,
          completedAt: new Date().toISOString(),
          answers
        });
      } else if (answers.some(value => value !== null)) draftAnswers = answers;
    }
    return { sessions, draftAnswers };
  }

  function sameAnswers(a, b) {
    return complete(a) && complete(b) && a.every((value, index) => value === b[index]);
  }

  return {
    questions,
    domains,
    english,
    labels,
    clean,
    complete,
    domainScores,
    totalScore,
    deltaText,
    validDate,
    seoulToday,
    isoToSeoulDate,
    formatKoreanDate,
    averageText,
    rankPriority,
    profileRows,
    prioritize,
    priorityReason,
    changeGroups,
    totalChangeSentence,
    parseImport,
    exportBundle,
    fromLegacy,
    sameAnswers
  };
});
