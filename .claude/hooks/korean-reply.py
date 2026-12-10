#!/usr/bin/env python3
"""사용자에게 하는 답은 한국어로 (사용자 요청).

- SessionStart, UserPromptSubmit: 매번 "한국어로 답하라"는 지시를 컨텍스트로 넣는다.
- Stop: 마지막 답에서 코드·경로를 뺀 글자 중 한글이 30% 미만이면 한 번 막고 한국어로 다시 쓰게 한다.
"""
import json
import re
import sys

RULE = ('사용자에게 하는 모든 답(진행 알림, 질문, 결과 보고, 커밋 전후 안내 포함)은 반드시 한국어로 쓴다. '
        '코드, 파일 경로, 명령, 식별자만 원문 그대로 둔다. 영어 문장으로 답하지 않는다.')


def last_reply(path):
    text = ''
    try:
        with open(path, encoding='utf-8') as f:
            for line in f:
                try:
                    entry = json.loads(line)
                except ValueError:
                    continue
                message = entry.get('message') or {}
                if entry.get('type') != 'assistant' or entry.get('isSidechain'):
                    continue
                content = message.get('content')
                if isinstance(content, list):
                    parts = [c.get('text', '') for c in content if isinstance(c, dict) and c.get('type') == 'text']
                    if any(p.strip() for p in parts):
                        text = '\n'.join(parts)
    except OSError:
        return ''
    return text


def hangul_ratio(text):
    text = re.sub(r'```.*?```', ' ', text, flags=re.S)
    text = re.sub(r'`[^`]*`', ' ', text)
    text = re.sub(r'\S*[/\\]\S*', ' ', text)
    text = re.sub(r'https?://\S+', ' ', text)
    hangul = len(re.findall(r'[가-힣]', text))
    latin = len(re.findall(r'[A-Za-z]', text))
    return hangul, latin


def main():
    try:
        data = json.load(sys.stdin)
    except ValueError:
        data = {}
    event = data.get('hook_event_name', '')
    if event in ('SessionStart', 'UserPromptSubmit'):
        print(json.dumps({'hookSpecificOutput': {'hookEventName': event, 'additionalContext': RULE}}, ensure_ascii=False))
        return
    if event == 'Stop':
        if data.get('stop_hook_active'):
            return
        text = data.get('last_assistant_message') or last_reply(data.get('transcript_path', ''))
        hangul, latin = hangul_ratio(text or '')
        if hangul + latin >= 40 and hangul / (hangul + latin) < 0.3:
            print(json.dumps({'decision': 'block', 'reason': '방금 답이 영어로 쓰였습니다. ' + RULE + ' 같은 내용을 한국어로 다시 써서 답하세요.'}, ensure_ascii=False))


if __name__ == '__main__':
    main()
