#!/usr/bin/env python3
# -*- coding: utf-8 -*-

import csv
import json
import re
import shutil
import ssl
import time
import unicodedata
from datetime import datetime
from html import unescape
from html.parser import HTMLParser
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen


기준_URL = "https://rule.kaist.ac.kr"  # KAIST 원규관리시스템 기본 주소
저장_폴더 = "콘텐츠_수정/원규_수집"  # 수집 결과를 저장할 폴더 이름
수집_원규그룹 = [1, 3]  # 1은 원규1(규정/요령), 3은 원규2(지침/기준)
폐지원규_포함 = False  # True로 바꾸면 폐지된 원규까지 함께 저장
PDF_저장 = False  # True로 바꾸면 가능한 원규 PDF도 함께 다운로드
HWP_저장 = False  # True로 바꾸면 가능한 원규 HWP도 함께 다운로드
첨부파일_저장 = False  # True로 바꾸면 별표/별지 첨부파일도 함께 다운로드
최대_수집건수 = None  # 테스트할 때 숫자를 넣고, 전체 수집은 None으로 둠
기존_생성파일_정리 = True  # True면 최신 수집 전 html·text·json 구본을 정리
요청간_대기초 = 0.25  # 서버에 부담을 주지 않도록 요청 사이에 쉬는 시간
SSL_검증_끄기 = True  # 현재 macOS Python에서 KAIST 인증서 체인이 실패할 때 True 유지
사용자_에이전트 = "Mozilla/5.0 KAIST-rule-archiver/1.0"  # 서버에 전달할 User-Agent


class 텍스트추출기(HTMLParser):
    def __init__(self):
        super().__init__()
        self.조각들 = []  # HTML에서 추출한 텍스트 조각을 담는 목록
        self.건너뛰기_깊이 = 0  # script/style처럼 무시할 태그 안쪽 깊이

    def handle_starttag(self, tag, attrs):
        if tag in {"script", "style"}:
            self.건너뛰기_깊이 += 1
            return
        if tag in {"div", "p", "br", "tr", "table", "li", "h1", "h2", "h3"}:
            self.조각들.append("\n")
        if tag == "td":
            self.조각들.append(" ")

    def handle_endtag(self, tag):
        if tag in {"script", "style"} and self.건너뛰기_깊이 > 0:
            self.건너뛰기_깊이 -= 1
            return
        if tag in {"div", "p", "tr", "table", "li", "h1", "h2", "h3"}:
            self.조각들.append("\n")

    def handle_data(self, data):
        if self.건너뛰기_깊이 == 0:
            self.조각들.append(data)

    def get_text(self):
        return "".join(self.조각들)


def 요청하기(경로, 데이터=None):
    주소 = 경로 if 경로.startswith("http") else 기준_URL + 경로  # 절대/상대 주소 모두 처리
    본문 = None if 데이터 is None else urlencode(데이터).encode("utf-8")  # POST 데이터 인코딩
    요청 = Request(주소, data=본문, headers={"User-Agent": 사용자_에이전트})  # 서버 요청 객체
    컨텍스트 = ssl._create_unverified_context() if SSL_검증_끄기 else None  # SSL 검증 설정
    with urlopen(요청, timeout=40, context=컨텍스트) as 응답:
        return 응답.read(), dict(응답.headers), 응답.geturl()


def 텍스트로_요청(경로):
    바이트, 헤더, 최종주소 = 요청하기(경로)  # 원격 HTML 요청
    return 바이트.decode("utf-8", "replace"), 헤더, 최종주소


def 안전한_파일명(값, 최대길이=110):
    값 = unicodedata.normalize("NFC", 값 or "이름없음")  # macOS 한글 파일명 안정화
    값 = re.sub(r"[\\/:*?\"<>|]+", "_", 값)  # 파일명에 쓸 수 없는 문자 제거
    값 = re.sub(r"\s+", " ", 값).strip()  # 공백 정리
    return 값[:최대길이].rstrip(" .") or "이름없음"


def 정리된_문장(값):
    값 = unescape(값 or "")  # HTML 엔티티 복원
    값 = re.sub(r"<[^>]+>", " ", 값)  # 남은 HTML 태그 제거
    값 = re.sub(r"\s+", " ", 값).strip()  # 줄바꿈과 공백 정리
    return 값


def 날짜_포맷(숫자문자열):
    if not 숫자문자열 or len(숫자문자열) != 8:
        return ""  # 날짜가 없으면 빈 문자열
    return f"{숫자문자열[:4]}-{숫자문자열[4:6]}-{숫자문자열[6:]}"  # YYYY-MM-DD 형식


def 트리_JSON_추출(HTML):
    찾음 = re.search(r"var\s+zNodes\s*=\s*(\[.*?\]);", HTML, re.S)  # 트리 데이터 JS 배열 찾기
    if not 찾음:
        raise ValueError("zNodes 트리 데이터를 찾지 못했습니다.")
    return json.loads(찾음.group(1))  # JS 배열이 JSON 형태라 그대로 파싱


def 분류경로_만들기(노드, 노드맵):
    경로 = []  # 상위 분류명을 담을 목록
    현재 = 노드
    while 현재 and 현재.get("pId") != 현재.get("id"):
        부모 = 노드맵.get(현재.get("pId"))
        if not 부모:
            break
        이름 = 부모.get("name")
        if 이름:
            경로.append(이름)
        현재 = 부모
    return " > ".join(reversed(경로))  # 루트부터 말단까지 표시


def 원규목록_수집():
    전체 = []  # 모든 원규 노드를 담을 목록
    for 그룹 in 수집_원규그룹:
        HTML, _, _ = 텍스트로_요청(f"/lmxsrv/law/lawTree.do?LAWGROUP={그룹}&SEQ_TARGET=&MODE=srvlist&TREE_SEARCH_BOOL=y")
        노드들 = 트리_JSON_추출(HTML)
        노드맵 = {노드.get("id"): 노드 for 노드 in 노드들}
        for 노드 in 노드들:
            if str(노드.get("folder")) != "0":
                continue  # 분류 폴더는 건너뜀
            if 노드.get("typeCode") != "1301":
                continue  # 일반 원규가 아닌 게시판형 항목은 건너뜀
            if not 폐지원규_포함 and str(노드.get("abolition")) == "1":
                continue  # 폐지 원규 제외 설정
            노드["category_path"] = 분류경로_만들기(노드, 노드맵)
            전체.append(노드)
    중복제거 = {}  # 같은 SEQ가 여러 트리에 잡힐 때 최신 hseq 기준으로 정리
    for 노드 in 전체:
        키 = (노드.get("id"), 노드.get("hseq"))
        중복제거[키] = 노드
    결과 = sorted(중복제거.values(), key=lambda x: (x.get("lawgroup", 0), x.get("category_path", ""), x.get("name", "")))
    if 최대_수집건수 is not None:
        결과 = 결과[:최대_수집건수]  # 테스트 수집 수 제한
    return 결과


def 본문_HTML_정리(HTML):
    이력 = [정리된_문장(x) for x in re.findall(r'<div[^>]+class="history"[^>]*>(.*?)</div>', HTML, re.S)]  # 연혁 추출
    제목 = 정리된_문장(re.search(r'<span[^>]+class="lawname"[^>]*>(.*?)</span>', HTML, re.S).group(1)) if re.search(r'<span[^>]+class="lawname"[^>]*>(.*?)</span>', HTML, re.S) else ""  # 원규명 추출
    부서 = 정리된_문장(re.search(r"소관부서\s*:\s*([^<\n\r]+)", HTML).group(1)) if re.search(r"소관부서\s*:\s*([^<\n\r]+)", HTML) else ""  # 소관부서 추출

    정리HTML = re.sub(r"<script\b.*?</script>", " ", HTML, flags=re.S | re.I)  # 스크립트 제거
    정리HTML = re.sub(r"<style\b.*?</style>", " ", 정리HTML, flags=re.S | re.I)  # 스타일 제거
    정리HTML = re.sub(r"<ul[^>]+class=\"doc_btn\".*?</ul>", " ", 정리HTML, flags=re.S | re.I)  # 조항 버튼 제거
    정리HTML = re.sub(r"<div[^>]+style=\"display\s*:\s*none;?\".*?</div>", " ", 정리HTML, flags=re.S | re.I)  # 숨김 영역 제거
    정리HTML = re.sub(r"<input\b[^>]*>", " ", 정리HTML, flags=re.S | re.I)  # 체크박스 제거
    정리HTML = re.sub(r"<img\b[^>]*>", " ", 정리HTML, flags=re.S | re.I)  # 이미지 버튼 제거

    파서 = 텍스트추출기()
    파서.feed(정리HTML)
    원문텍스트 = 파서.get_text()
    줄들 = []
    제외문구 = {
        "조항",
        "목록",
        "원규명 선택",
        "전체 조문 선택/해제",
        "내용보기",
        "내용보기/숨기기",
        "다운받기",
    }  # 수집에 불필요한 UI 문구
    for 줄 in 원문텍스트.splitlines():
        줄 = re.sub(r"\s+", " ", unescape(줄)).strip()
        if not 줄:
            continue
        if 줄 in 제외문구:
            continue
        if "조항 테이블입니다" in 줄:
            continue
        if "onclick=" in 줄 or "thisCheckJo" in 줄:
            continue  # 체크박스/버튼 자바스크립트 조각 제거
        if "type=\"checkbox\"" in 줄 or "type='checkbox'" in 줄:
            continue  # 체크박스 HTML 조각 제거
        if 줄.endswith("선택/해제"):
            continue
        줄들.append(줄)

    텍스트 = "\n".join(줄들)
    텍스트 = re.sub(r"\n{3,}", "\n\n", 텍스트).strip()
    return 제목, 부서, 이력, 텍스트


def 첨부목록_추출(HTML):
    첨부들 = []  # 별표/별지 다운로드 후보 목록
    패턴 = re.compile(r'<span[^>]+class="attach_file"[^>]*>(.*?)</span>.*?fileDown\(\s*\'(\d+)\'\s*,\s*\'attach\'\s*\)', re.S)
    for 이름HTML, 파일SEQ in 패턴.findall(HTML):
        첨부들.append({"file_seq": 파일SEQ, "name": 정리된_문장(이름HTML), "type": "attach"})
    return 첨부들


def 파일_다운로드(파일SEQ, 파일유형, 저장경로):
    try:
        바이트, 헤더, _ = 요청하기("/lmxsrv/fileDown.do", {"FILE_SEQ": 파일SEQ, "FILE_TYPE": 파일유형})
    except (HTTPError, URLError, TimeoutError) as 오류:
        return False, f"요청 실패: {오류}"  # 네트워크 오류 기록

    앞부분 = 바이트[:300].lower()
    if b"<html" in 앞부분 or b"<!doctype html" in 앞부분:
        return False, "HTML 응답 수신: 로그인 필요 또는 파일 없음"  # 파일 대신 로그인 HTML이 온 경우

    저장경로.parent.mkdir(parents=True, exist_ok=True)
    저장경로.write_bytes(바이트)
    return True, 헤더.get("Content-Disposition", "")  # 저장 성공과 서버 파일명 정보


def 저장하기():
    시작시각 = datetime.now().strftime("%Y%m%d_%H%M%S")  # 이번 수집 실행 시각
    루트 = Path(저장_폴더)
    HTML폴더 = 루트 / "html"
    텍스트폴더 = 루트 / "text"
    JSON폴더 = 루트 / "json"
    PDF폴더 = 루트 / "pdf"
    HWP폴더 = 루트 / "hwp"
    첨부폴더 = 루트 / "attachments"

    if 기존_생성파일_정리:
        for 폴더 in [HTML폴더, 텍스트폴더, JSON폴더]:
            if 폴더.exists():
                shutil.rmtree(폴더)  # 개정 전 파일이 최신 수집본과 섞이지 않게 정리

    for 폴더 in [HTML폴더, 텍스트폴더, JSON폴더]:
        폴더.mkdir(parents=True, exist_ok=True)

    원규들 = 원규목록_수집()
    색인 = []
    실패 = []

    for 번호, 원규 in enumerate(원규들, start=1):
        SEQ = str(원규.get("id"))  # 원규 고유 번호
        HSEQ = str(원규.get("hseq"))  # 현재 개정 이력 번호
        그룹 = str(원규.get("lawgroup"))  # 원규 그룹 번호
        이름 = 원규.get("name", "")  # 트리에서 가져온 원규명
        파일기본명 = 안전한_파일명(f"{번호:03d}_{이름}_SEQ{SEQ}_H{HSEQ}")  # 저장 파일 기본명
        본문경로 = f"/lmxsrv/law/lawFullContent.do?SEQ={SEQ}&SEQ_HISTORY={HSEQ}"

        print(f"[{번호}/{len(원규들)}] {이름} 저장 중", flush=True)
        try:
            HTML, _, _ = 텍스트로_요청(본문경로)
            if "/sso/iamLogin.jsp" in HTML or "처리 중 입니다" in HTML and "lawcontent" not in HTML:
                raise ValueError("본문 접근이 로그인으로 막혔습니다.")
            제목, 부서, 이력, 텍스트 = 본문_HTML_정리(HTML)
            첨부들 = 첨부목록_추출(HTML)

            HTML파일 = HTML폴더 / f"{파일기본명}.html"
            TXT파일 = 텍스트폴더 / f"{파일기본명}.txt"
            JSON파일 = JSON폴더 / f"{파일기본명}.json"
            HTML파일.write_text(HTML, encoding="utf-8")
            TXT파일.write_text(텍스트, encoding="utf-8")

            메타 = {
                "seq": SEQ,
                "seq_history": HSEQ,
                "lawgroup": 그룹,
                "name_from_tree": 이름,
                "title": 제목 or 이름,
                "department": 부서,
                "category_path": 원규.get("category_path", ""),
                "abolition": str(원규.get("abolition", "")),
                "law_type": str(원규.get("lawType", "")),
                "latest_history_text": 이력[-1] if 이력 else "",
                "history": 이력,
                "source_content_url": 기준_URL + 본문경로,
                "detail_url": f"{기준_URL}/lmxsrv/law/lawDetail.do?SEQ={SEQ}&SEQ_HISTORY={HSEQ}&LAWGROUP={그룹}&PAGE_MODE=&TREE_MODE=0",
                "html_file": str(HTML파일),
                "text_file": str(TXT파일),
                "attachments": 첨부들,
                "content_text": 텍스트,
            }

            다운로드_상태 = []
            if PDF_저장:
                성공, 메시지 = 파일_다운로드(HSEQ, "oriPdf", PDF폴더 / f"{파일기본명}.pdf")
                다운로드_상태.append({"type": "pdf", "ok": 성공, "message": 메시지})
            if HWP_저장:
                성공, 메시지 = 파일_다운로드(HSEQ, "ori", HWP폴더 / f"{파일기본명}.hwp")
                다운로드_상태.append({"type": "hwp", "ok": 성공, "message": 메시지})
            if 첨부파일_저장:
                for 첨부 in 첨부들:
                    첨부명 = 안전한_파일명(f"{파일기본명}_{첨부['name']}")
                    성공, 메시지 = 파일_다운로드(첨부["file_seq"], "attach", 첨부폴더 / f"{첨부명}.bin")
                    다운로드_상태.append({"type": "attach", "file_seq": 첨부["file_seq"], "ok": 성공, "message": 메시지})
                    time.sleep(요청간_대기초)
            메타["download_status"] = 다운로드_상태
            JSON파일.write_text(json.dumps(메타, ensure_ascii=False, indent=2), encoding="utf-8")

            색인.append({
                "seq": SEQ,
                "seq_history": HSEQ,
                "lawgroup": 그룹,
                "title": 제목 or 이름,
                "department": 부서,
                "category_path": 원규.get("category_path", ""),
                "latest_history_text": 이력[-1] if 이력 else "",
                "detail_url": 메타["detail_url"],
                "content_url": 메타["source_content_url"],
                "text_file": str(TXT파일),
                "json_file": str(JSON파일),
                "attachment_count": len(첨부들),
            })
        except Exception as 오류:
            실패.append({"seq": SEQ, "seq_history": HSEQ, "title": 이름, "error": str(오류)})
            print(f"  실패: {오류}", flush=True)
        time.sleep(요청간_대기초)

    색인CSV = 루트 / "index.csv"
    색인JSONL = 루트 / "index.jsonl"
    실패JSON = 루트 / "failures.json"
    실행정보JSON = 루트 / "run_info.json"

    필드 = ["seq", "seq_history", "lawgroup", "title", "department", "category_path", "latest_history_text", "detail_url", "content_url", "text_file", "json_file", "attachment_count"]
    with 색인CSV.open("w", newline="", encoding="utf-8-sig") as 파일:
        작성기 = csv.DictWriter(파일, fieldnames=필드)
        작성기.writeheader()
        작성기.writerows(색인)
    with 색인JSONL.open("w", encoding="utf-8") as 파일:
        for 항목 in 색인:
            파일.write(json.dumps(항목, ensure_ascii=False) + "\n")
    실패JSON.write_text(json.dumps(실패, ensure_ascii=False, indent=2), encoding="utf-8")
    실행정보JSON.write_text(json.dumps({
        "started_at": 시작시각,
        "finished_at": datetime.now().strftime("%Y%m%d_%H%M%S"),
        "source": 기준_URL,
        "groups": 수집_원규그룹,
        "include_abolished": 폐지원규_포함,
        "total_found": len(원규들),
        "saved_count": len(색인),
        "failed_count": len(실패),
        "pdf_download": PDF_저장,
        "hwp_download": HWP_저장,
        "attachment_download": 첨부파일_저장,
    }, ensure_ascii=False, indent=2), encoding="utf-8")

    print(f"\n완료: {len(색인)}건 저장, {len(실패)}건 실패", flush=True)
    print(f"저장 위치: {루트.resolve()}", flush=True)
    print(f"색인 파일: {색인CSV.resolve()}", flush=True)


if __name__ == "__main__":
    저장하기()
