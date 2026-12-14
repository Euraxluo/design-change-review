import argparse
import collections
import html
import json
import pathlib
import re


LABELS = {"I":"目标有歧义","B":"行为规则未定","C":"遗漏现状或保留项","A":"验收未覆盖终点","E":"明确要求未落实","N":"正常迭代","U":"证据不足"}
ACTIONS = {"I":"确认谁使用、在哪使用、最后必须得到什么。","B":"用一个正例和一个边界例确认动作与状态。","C":"先查旧实现和调用方，改后逐项比对要保留的内容。","A":"先确定使用入口、角色和目标环境，再核对终点。","E":"保留原指令中的范围、顺序和交付方式，交付前逐项核对。"}
PRIVATE = re.compile(r"[a-z][a-z0-9+.-]*://|~[/\\]|[a-z]:\\|/(?:Users|home|tmp|var|private|etc|root)/|(?:\d{1,3}\.){3}\d{1,3}|[0-9]{9,}|[\w.-]+@[\w.-]+|sk-[\w-]{12,}|(?:password|token|secret|api.?key|cookie)\s*[:=：]\s*\S+|密码|私钥|密钥|口令|bearer\s+\S+",re.I)


def load_cases(data,files):
    windows = {item["id"]:item for item in data["windows"]}
    seen = set()
    cases = []
    for path in files:
        for number,line in enumerate(path.read_text(encoding="utf-8-sig").splitlines(),1):
            if not line.strip():
                continue
            parts = [value.strip() for value in line.split("|")]
            if len(parts)!=7 or not all(parts) or parts[0] not in windows or parts[1] not in LABELS or parts[0] in seen:
                raise ValueError(f"{path.name} 第 {number} 行编号、重复项、列数或分类有问题")
            if PRIVATE.search(line):
                raise ValueError(f"{path.name} 第 {number} 行请先脱敏")
            key,kind,title,before,answer,reply,action = parts
            seen.add(key)
            window = windows[key]
            cases.append(dict(key=key,kind=kind,title=title,before=before,answer=answer,reply=reply,action=action,
                              date=window["date"],thread=window["thread"][:8],final=window["prior_final"],hit=bool(window["signals"])))
    return sorted(cases,key=lambda case:(case["date"],case["thread"],int(case["key"].split("-")[-1])),reverse=True)


def ranking(cases):
    scores = []
    for kind in ACTIONS:
        selected = [case for case in cases if case["kind"]==kind]
        scores.append((len({case["thread"] for case in selected}),len(selected),kind))
    return sorted(scores,key=lambda score:(-score[0],-score[1],score[2]))


def render(data,cases,notes):
    kept = [case for case in cases if case["kind"] in ACTIONS]
    threads = data["threads"]
    windows = data["windows"]
    dates = [date for thread in threads.values() for date in thread["dates"]]
    count = len(kept)
    clarification = sum(case["kind"] in ("I","B") for case in kept)
    frequency = collections.Counter(case["thread"] for case in kept)
    largest = {key for key,value in frequency.items() if value==max(frequency.values())}
    scores = ranking(kept)
    def leaders(subset):
        ranks = ranking(subset)
        return "、".join(LABELS[kind] for covered,amount,kind in ranks if amount and (covered,amount)==ranks[0][:2]) or "无"
    escape = html.escape
    bars = "".join(f'<button data-kind="{kind}"><b>{LABELS[kind]}</b><span class="rail"><i style="width:{covered*100/max(scores[0][0],1):.2f}%"></i></span><strong>{covered} 个会话</strong><span>{amount} 件</span></button>' for covered,amount,kind in scores)
    months = sorted(set(date[:7] for date in dates))
    table = ""
    for month in months:
        subset = [case for case in kept if case["date"].startswith(month)]
        cells = [month,sum(any(day.startswith(month) for day in thread["dates"]) for thread in threads.values()),
                 sum(day.startswith(month) for day in dates),sum(row["date"].startswith(month) for row in windows),
                 sum(row["date"].startswith(month) and bool(row["signals"]) for row in windows),len(subset),
                 sum(case["kind"] in ("I","B") for case in subset)]
        table += "<tr>"+"".join(f"<td>{value}</td>" for value in cells)+"</tr>"
    cards = ""
    for case in cases:
        labels = ["先前要求","当时的处理","后续反馈","预防动作" if case["kind"] in ACTIONS else "排除原因"]
        details = "".join(f"<div><dt>{label}</dt><dd>{escape(case[field])}</dd></div>" for label,field in zip(labels,["before","answer","reply","action"]))
        source = "最终答复" if case["final"] else "过程消息或未标记"
        cards += f'''<details data-code="{case["kind"]}" data-month="{case["date"][:7]}"><summary><time>{case["date"]}</time><b>{escape(case["title"])}</b><em>{LABELS[case["kind"]]}</em></summary><dl>{details}</dl><small>{escape(case["key"])} · {source} · {"规则命中" if case["hit"] else "补读发现"}</small></details>'''
    options = "".join(f'<option value="{kind}">{label}</option>' for kind,label in LABELS.items())
    periods = "".join(f'<option>{month}</option>' for month in months)
    observations = "".join(f"<article><h3>{escape(title)}</h3><p>{escape(body)}</p></article>" for title,body in notes)
    if not observations:
        observations = "".join(f"<article><h3>{LABELS[kind]}</h3><p>{ACTIONS[kind]}</p></article>" for covered,amount,kind in scores if covered)
    values = dict(START=data["start"],END=data["end"],ZONE=escape(data["zone"]),THREADS=len(threads),MESSAGES=len(dates),PAIRS=len(windows),
                  HITS=sum(bool(row["signals"]) for row in windows),N=count,COVER=len(frequency),OTHER=len(cases)-count,
                  MOTIVE=clarification,AGENT=count-clarification,TOP=leaders(kept),BARS=bars,OBS=observations,MONTHS=table,
                  FINAL=leaders([case for case in kept if case["final"]]),DROP=leaders([case for case in kept if case["thread"] not in largest]),
                  PEAK=max(frequency.values(),default=0),UNFLAGGED=sum(not case["hit"] for case in kept),OPTIONS=options,PERIODS=periods,CARDS=cards,
                  SOURCES=data["stats"].get("files",0),EXEC=data["stats"].get("exec_threads",0),SKIPPED=data["stats"].get("excluded_threads",0),
                  MULTI=sum(len(thread["dates"])>1 for thread in threads.values()),PAIRTHREADS=len({row["thread"] for row in windows}),
                  COPIES=data["stats"].get("inherited_user",0),RETRIES=data["stats"].get("adjacent_retries",0),
                  ERRORS=sum(value for key,value in data["stats"].items() if key.startswith(("file_error","bad_line"))))
    template = pathlib.Path(__file__).with_name("report.html").read_text(encoding="utf-8")
    if not kept:
        template = re.sub(r"<p>按涉及的不同会话数.*?</p>","<p>复核中没有足够证据确认返工。请检查窗口和排除例，再决定是否调整工作流。</p>",template)
    return re.sub(r"@@(\w+)@@",lambda match:str(values[match[1]]),template)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("scan",type=pathlib.Path)
    parser.add_argument("reviews",nargs="+",type=pathlib.Path)
    parser.add_argument("--notes",type=pathlib.Path,help="可选，JSON 格式的标题与正文二元组列表")
    parser.add_argument("--out",required=True,type=pathlib.Path)
    options = parser.parse_args()
    data = json.loads(options.scan.read_text(encoding="utf-8"))
    cases = load_cases(data,options.reviews)
    notes = json.loads(options.notes.read_text(encoding="utf-8")) if options.notes else []
    if not isinstance(notes,list) or any(not isinstance(pair,list) or len(pair)!=2 or not all(isinstance(value,str) for value in pair) for pair in notes):
        raise ValueError("请提供由标题和正文组成的字符串二元组列表")
    if PRIVATE.search(json.dumps(notes,ensure_ascii=False)):
        raise ValueError("请先对报告补充说明脱敏")
    content = render(data,cases,notes)
    with options.out.open("x",encoding="utf-8") as output:
        options.out.chmod(0o600)
        output.write(content)
    print("不同会话数 / 事件数 / 分类",ranking(cases))


if __name__=="__main__":
    main()
