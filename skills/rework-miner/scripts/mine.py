import argparse
import collections
import concurrent.futures
import datetime
import hashlib
import io
import json
import os
import pathlib
import re
import sys
import uuid
from zoneinfo import ZoneInfo


AUTO = re.compile(r"^(?:# AGENTS\.md|<environment_context>|<turn_aborted>|<subagent|<instructions>|<system|<permissions|<local-command|<command-|<task-notification|<collaboration_mode>|<user_instructions>|\[Orca:|─+ From:|You have \d+ orchestration|You are (?:working|a |an )|Continue work from the prior|<chat-history-summary>|Automation(?: ID)?:|Base directory for this skill|## Task\b|<skill>|<skills_instructions>|<app-context>|<hook_|<tool_|<session_|<plugin_|<review_|<proposed_plan>|<user_action>|<codex_|# Context from my IDE:.*<turn_aborted>)",re.I)
SENSITIVE = re.compile(r"密码|口令|私钥|密钥|身份证|(?:authorization|secret|api.?key|bearer|password|passphrase|cookies?|token)\s*[:= ]\s*\S+|sk[-_]|-----BEGIN|credential|://[^ ]+@",re.I)
MASK = re.compile(r"(?:https?|file|codex|plugin)://\S+|(?:/Users/|/private/|/var/|/tmp/|~/)\S+|[\w.+-]+@[\w.-]+|\b(?:\d{1,3}\.){3}\d{1,3}\b|[a-zA-Z0-9/_+=.-]{22,}|\d{6,}[xX]?|[\w.-]+\.(?:com|cn|net|org|internal)\b|<image[^>]*>.*?</image>",re.I|re.S)
SIGNALS = {
    "correction": r"我的意思|我的需求|我[指说讲想要提]的|我[想需]要的是|理解[错反]|没[有]?理解|不是(这个|这样|让你|说|要|应该|叫你|那个|这么)|不对[吧啊，。 ？！]|搞错|搞反|弄错|我只是|我只需要|应该是这样|纠正|我强调|说清楚|你怎么把|你先理解",
    "scope": r"不要(再|去|给我|改|动|加|搞|写|删除|生成)|不应该|只需要|别再|保留原|[漏丢]了|不见了|原[本来]的|范围|之前不是|之前[已经做说有]+|怎么[没少]|为啥[没少]|没让你|并没有|还是用原|不要扩大|我之前|已经[有说]过",
    "failure": r"还是(没|不|有|会|太|很|无法|报错|失败|卡)|仍然|依然|没[有]?(效果|生效|反应|变化|解决)|又(出|不|有|报|是)|不行[啊。，了]|打不开|点不了|无法点击|空的|白屏|不[能可]用|没好|不正确|错了|不符合|不满意|做的[啥很]|这是什么|搞什么|你在干|服了|[?？]{2,}",
    "evidence": r"你(自己|没有|没|到底|是不是|有|真的|确定|应该|能不能)|测[试]?过|验证[了过]|真[机实]|你看[了过]|跑过|我让你|我不是|我都|为啥还|为什么还|怎么还|重[做写]|重新[梳整设]|没用我的|没有用我|我希望的是|我指|你理解",
    "qualification": r"主要是|其实是|只要|我更|我期望|我本意|[应可]该只|正确的|我的目标|最终[目的要结]|而不是|而且要|我只想|而是|必须是|必须要|要求是|尽量不要|没必要|不要.*只|保持不变|不是.*是|能不能.*直接|应该.*而",
}
RULES = {key:re.compile(value,re.I) for key,value in SIGNALS.items()}
ADMISSION = re.compile(r"我.{0,8}(?:错|漏|误解|只做|没有|没做|没按|没用)|你说得对|你说的对|上一版|上轮.{0,8}(?:不对|没|错)|确实.{0,8}(?:问题|漏|不对|没)|之前.{0,8}(?:误|不对|漏)|重新修|已恢复|已改回")


def clean(text):
    if SENSITIVE.search(text):
        return "〔已隐去〕"
    return MASK.sub("…"," ".join(text.split()))[:260]


def human(text):
    text = re.split(r"## My request(?: for Codex)?:",text)[-1].strip()
    text = re.sub(r"^# Files (?:mentioned|pasted) by the user:.*?## My request:\s*", "",text,flags=re.S)
    if not text or AUTO.search(text) or "orchestration check --run" in text[:220] or re.match(r"^<(?!image[\s>])[\w-]+(?:\s|>)",text):
        return ""
    return text


def inherited(payload, fork_time):
    if not fork_time:
        return False
    details = payload.get("internal_chat_message_metadata_passthrough") or {}
    moment = details.get("create_time")
    if isinstance(moment,(float,int)) and 1e9 < moment < 1e11:
        return moment < fork_time
    try:
        identifier = uuid.UUID((payload.get("id") or "").removeprefix("msg_"))
    except ValueError:
        return False
    return identifier.version == 7 and (identifier.int >> 80) < int(fork_time * 1000)


def read_file(path, start, end, timezone):
    events = []
    counts = collections.Counter()
    thread = ""
    source = ""
    fork_time = None
    try:
        if path.suffix == ".zst":
            try:
                from compression import zstd
                handle = zstd.open(path,"rb")
            except ImportError:
                import zstandard
                handle = zstandard.open(str(path),"rb")
        else:
            handle = path.open("rb")
        with io.BufferedReader(handle,buffer_size=262144) as stream:
            for raw in stream:
                head = raw[:900]
                if not thread:
                    meta = json.loads(raw)["payload"]
                    thread = meta["id"]
                    if meta.get("forked_from_id") and not meta.get("history_base") and meta.get("timestamp"):
                        fork_time = datetime.datetime.fromisoformat(meta["timestamp"].replace("Z","+00:00")).timestamp()
                    source = meta.get("source","unknown")
                    if isinstance(source,dict):
                        source = "subagent" if "subagent" in source else "unknown"
                    if source == "subagent":
                        break
                    continue
                if not head.strip() and not raw.strip():
                    continue
                if raw.startswith(b'{"timestamp":') and b'"type":"response_item"' not in head and b'"type":"' in head and raw[-3:].rstrip().endswith(b"}"):
                    continue
                try:
                    message = json.loads(raw)
                except ValueError:
                    counts["bad_line"] += 1
                    continue
                if message.get("type") != "response_item":
                    continue
                payload = message["payload"]
                role = payload.get("role")
                if role not in ("user","assistant") or payload.get("type") != "message":
                    continue
                time = datetime.datetime.fromisoformat(message["timestamp"].replace("Z","+00:00")).astimezone(timezone)
                if not start <= time.date() <= end:
                    continue
                text = "\n".join(part.get("text","") for part in payload.get("content",[]) if isinstance(part,dict)).strip()
                if role == "user":
                    text = human(text)
                    if not text:
                        counts["context_or_empty"] += 1
                        continue
                elif not text:
                    continue
                if inherited(payload,fork_time):
                    counts["inherited_"+role] += 1
                    continue
                identity = payload.get("id") or hashlib.sha256((role+time.isoformat()+text).encode()).hexdigest()
                events.append((time,identity,role,text,payload.get("phase","")))
    except Exception as error:
        counts["file_error_"+type(error).__name__] += 1
    return thread,source,events,counts


def scan(options):
    folder = options.home
    timezone = ZoneInfo(options.zone)
    paths = sorted(path for base in ["sessions","archived_sessions"] for path in (folder/base).rglob("rollout-*.jsonl*") if path.name.endswith((".jsonl",".jsonl.zst")))
    if not paths:
        raise SystemExit("没有找到本地会话文件，请检查 --home")
    counts = collections.Counter(files=len(paths))
    groups = collections.defaultdict(dict)
    sources = {}
    with concurrent.futures.ThreadPoolExecutor(options.jobs) as pool:
        for thread,source,events,stats in pool.map(lambda path:read_file(path,options.start,options.end,timezone),paths):
            counts.update(stats)
            counts["files_"+source] += 1
            if events:
                counts["files_in_window"] += 1
            for event in events:
                sources[thread] = source
                if event[1] in groups[thread]:
                    counts["replayed_messages"] += 1
                groups[thread][event[1]] = event
    windows = []
    threads = {}
    for thread,items in sorted(groups.items()):
        turns = []
        role_source = sources[thread]
        for time,identity,role,text,phase in sorted(items.values(),key=lambda item:item[0]):
            if role == "user":
                if turns and not turns[-1]["answer"] and turns[-1]["user"] == text:
                    counts["adjacent_retries"] += 1
                    continue
                turns.append({"date":time.date().isoformat(),"user":text,"answer":"","final":False})
            elif turns and (phase == "final_answer" or not turns[-1]["final"]):
                turns[-1].update(answer=text,final=phase=="final_answer")
        if not turns:
            continue
        if role_source == "exec":
            counts["exec_threads"] += 1
            counts["exec_users"] += len(turns)
            continue
        if any(thread.startswith(prefix) for prefix in options.exclude):
            counts["excluded_threads"] += 1
            continue
        threads[thread] = {"dates":[turn["date"] for turn in turns],"source":role_source}
        previous = None
        for number,turn in enumerate(turns,1):
            if previous is not None:
                flags = [label for label,rule in RULES.items() if rule.search(turn["user"][:1200])]
                if ADMISSION.search(turn["answer"][:260]):
                    flags.append("admission")
                key = f"{thread[:8]}-{number}"
                record = dict(id=key,thread=thread,date=turn["date"],prior=previous,signals=flags,prior_final=turns[previous-1]["final"])
                if options.preview:
                    record.update(before=clean(turns[previous-1]["user"]),answer=clean(turns[previous-1]["answer"]),reply=clean(turn["user"]),after=clean(turn["answer"]))
                windows.append(record)
            if turn["answer"]:
                previous = number
    if len({row["id"] for row in windows}) != len(windows):
        raise SystemExit("会话短编号冲突，请扩大编号前缀")
    return dict(stats=counts,threads=threads,windows=windows,start=str(options.start),end=str(options.end),zone=options.zone)


def main():
    parser = argparse.ArgumentParser(description="从本机 Codex rollout 筛查返工候选，信号不代表已确认返工")
    parser.add_argument("--home",type=pathlib.Path,default=pathlib.Path(os.environ.get("CODEX_HOME") or pathlib.Path.home()/".codex"))
    parser.add_argument("--start",type=datetime.date.fromisoformat,required=True)
    parser.add_argument("--end",type=datetime.date.fromisoformat,required=True)
    parser.add_argument("--zone",default="Asia/Shanghai")
    parser.add_argument("--jobs",type=int,default=4)
    parser.add_argument("--exclude",action="append",default=[])
    parser.add_argument("--preview",action="store_true",help="私有工作目录中写入截短和初筛后的上下文，仍可能含敏感内容")
    parser.add_argument("--out",type=pathlib.Path,required=True)
    options = parser.parse_args()
    if options.end < options.start or options.jobs < 1:
        parser.error("日期或并发参数无效")
    result = scan(options)
    with options.out.open("x",encoding="utf-8") as output:
        options.out.chmod(0o600)
        json.dump(result,output,ensure_ascii=False)
    print(dict(result["stats"]),len(result["threads"]),len(result["windows"]),sum(bool(row["signals"]) for row in result["windows"]))
    if any(key.startswith(("file_error","bad_line")) for key in result["stats"]):
        sys.exit(2)


if __name__ == "__main__":
    main()
