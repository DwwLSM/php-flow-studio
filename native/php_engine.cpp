// PHP Flow Studio — C++20 engine core (lexer, tolerant parser, trace VM, SQL sim, explainer)
// Compiled to wasm32-wasi (reactor) by scripts/build-wasm.sh.
// Single C ABI export: engine_analyze(code, inputsJson) -> JSON (valid until next call).
#include <string>
#include <vector>
#include <map>
#include <unordered_map>
#include <memory>
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdlib>
#include <cstring>
#include <cstdio>
#include <utility>

namespace pfs {

using std::string;
using std::vector;

static string lower(const string& s) { string r = s; for (char& c : r) if (c >= 'A' && c <= 'Z') c = (char)(c - 'A' + 'a'); return r; }
static bool isIdentStart(char c) { unsigned char u = (unsigned char)c; return (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || c == '_' || u >= 128; }
static bool isIdentChar(char c) { return isIdentStart(c) || (c >= '0' && c <= '9'); }
static bool isDigit(char c) { return c >= '0' && c <= '9'; }

static string dtoa(double d) {
  if (std::isnan(d) || std::isinf(d)) return "0";
  if (d == (double)(long long)d && std::fabs(d) < 1e15) return std::to_string((long long)d);
  char buf[64];
  snprintf(buf, sizeof(buf), "%.10g", d);
  return string(buf);
}

// Truncate UTF-8 text to maxChars code points, appending an ellipsis when cut.
static string truncChars(const string& s, size_t maxChars) {
  size_t count = 0, i = 0;
  while (i < s.size()) {
    unsigned char c = (unsigned char)s[i];
    size_t len = 1;
    if ((c & 0xE0) == 0xC0) len = 2;
    else if ((c & 0xF0) == 0xE0) len = 3;
    else if ((c & 0xF8) == 0xF0) len = 4;
    if (i + len > s.size()) len = 1;
    if (count == maxChars) return s.substr(0, i) + "…";
    i += len;
    count++;
  }
  return s;
}

static string collapseWs(const string& s) {
  string r;
  bool pending = false;
  for (char c : s) {
    if (c == '\n' || c == '\r' || c == '\t' || c == ' ') { if (!r.empty()) pending = true; }
    else { if (pending) { r += ' '; pending = false; } r += c; }
  }
  return r;
}

static string jsonEscape(const string& s) {
  string r;
  r.reserve(s.size() + 8);
  for (unsigned char c : s) {
    switch (c) {
      case '"': r += "\\\""; break;
      case '\\': r += "\\\\"; break;
      case '\n': r += "\\n"; break;
      case '\r': r += "\\r"; break;
      case '\t': r += "\\t"; break;
      default:
        if (c < 0x20) { char buf[8]; snprintf(buf, sizeof(buf), "\\u%04x", c); r += buf; }
        else r += (char)c;
    }
  }
  return r;
}
static string jq(const string& s) { return "\"" + jsonEscape(s) + "\""; }
static string jbool(bool b) { return b ? "true" : "false"; }
static string jint(long long n) { return std::to_string(n); }
static string jnum(double d) { return dtoa(d); }

// ---------- tiny JSON reader (for the inputs payload) ----------
struct JVal {
  enum T { Null, Bool, Num, Str, Arr, Obj } t = Null;
  bool b = false;
  double n = 0;
  string s;
  vector<JVal> arr;
  std::map<string, JVal> obj;
  const JVal* find(const string& k) const { auto it = obj.find(k); return it == obj.end() ? nullptr : &it->second; }
  string str(const string& k, const string& def = "") const { auto v = find(k); return (v && v->t == Str) ? v->s : def; }
  bool flag(const string& k) const { auto v = find(k); return (v && v->t == Bool) ? v->b : false; }
};

struct JsonReader {
  const string& s;
  size_t i = 0;
  explicit JsonReader(const string& src) : s(src) {}
  void ws() { while (i < s.size() && (s[i] == ' ' || s[i] == '\n' || s[i] == '\r' || s[i] == '\t')) i++; }
  string parseStr() {
    string r;
    if (i >= s.size() || s[i] != '"') return r;
    i++;
    while (i < s.size() && s[i] != '"') {
      char c = s[i++];
      if (c == '\\' && i < s.size()) {
        char e = s[i++];
        switch (e) {
          case 'n': r += '\n'; break;
          case 't': r += '\t'; break;
          case 'r': r += '\r'; break;
          default: r += e;
        }
      } else r += c;
    }
    if (i < s.size()) i++;
    return r;
  }
  JVal parseVal() {
    ws();
    JVal v;
    if (i >= s.size()) return v;
    char c = s[i];
    if (c == '{') {
      v.t = JVal::Obj;
      i++;
      ws();
      while (i < s.size() && s[i] != '}') {
        ws();
        string k = parseStr();
        ws();
        if (i < s.size() && s[i] == ':') i++;
        v.obj[k] = parseVal();
        ws();
        if (i < s.size() && s[i] == ',') i++;
        ws();
      }
      if (i < s.size()) i++;
    } else if (c == '[') {
      v.t = JVal::Arr;
      i++;
      ws();
      while (i < s.size() && s[i] != ']') {
        v.arr.push_back(parseVal());
        ws();
        if (i < s.size() && s[i] == ',') i++;
        ws();
      }
      if (i < s.size()) i++;
    } else if (c == '"') {
      v.t = JVal::Str;
      v.s = parseStr();
    } else if (c == 't' || c == 'f') {
      v.t = JVal::Bool;
      v.b = (c == 't');
      while (i < s.size() && s[i] >= 'a' && s[i] <= 'z') i++;
    } else if (c == 'n') {
      v.t = JVal::Null;
      while (i < s.size() && s[i] >= 'a' && s[i] <= 'z') i++;
    } else {
      size_t j = i;
      while (j < s.size() && (isDigit(s[j]) || s[j] == '-' || s[j] == '+' || s[j] == '.' || s[j] == 'e' || s[j] == 'E')) j++;
      v.t = JVal::Num;
      v.n = std::strtod(s.substr(i, j - i).c_str(), nullptr);
      i = j;
    }
    return v;
  }
};

// ---------- tokens ----------
enum class TK { End, Ident, Var, Num, Str, Op };
struct StrPart { bool isVar; string text; };
struct Token {
  TK kind = TK::End;
  string text;
  bool dq = false;
  bool hasInterp = false;
  bool unterminated = false;
  vector<StrPart> parts;
  int line = 1;
  size_t start = 0, end = 0;
};

struct Lexer {
  const string& src;
  size_t i = 0;
  int line = 1;
  vector<Token> out;
  explicit Lexer(const string& s) : src(s) {}

  void pushTok(TK k, size_t st, int ln, string text) {
    Token t;
    t.kind = k;
    t.text = std::move(text);
    t.start = st;
    t.end = i;
    t.line = ln;
    out.push_back(std::move(t));
  }

  void run() {
    size_t n = src.size();
    while (i < n) {
      char c = src[i];
      if (c == '\n') { line++; i++; continue; }
      if (c == ' ' || c == '\t' || c == '\r') { i++; continue; }
      // PHP tags
      if (c == '<' && i + 4 < n && src[i + 1] == '?' && lower(src.substr(i + 2, 3)) == "php") { i += 5; continue; }
      if (c == '<' && i + 2 < n && src[i + 1] == '?' && src[i + 2] == '=') { i += 3; continue; }
      if (c == '?' && i + 1 < n && src[i + 1] == '>') { i += 2; continue; }
      // comments
      if ((c == '/' && i + 1 < n && src[i + 1] == '/') || c == '#') {
        while (i < n && src[i] != '\n') i++;
        continue;
      }
      if (c == '/' && i + 1 < n && src[i + 1] == '*') {
        i += 2;
        while (i + 1 < n && !(src[i] == '*' && src[i + 1] == '/')) { if (src[i] == '\n') line++; i++; }
        if (i + 1 < n) i += 2; else i = n;
        continue;
      }
      if (c == '\'' || c == '"') { lexString(); continue; }
      if (c == '$') {
        if (i + 1 < n && isIdentStart(src[i + 1])) {
          size_t st = i;
          int ln = line;
          i++;
          string name;
          while (i < n && isIdentChar(src[i])) name += src[i++];
          pushTok(TK::Var, st, ln, name);
        } else i++;
        continue;
      }
      if (isDigit(c)) {
        size_t st = i;
        int ln = line;
        string num;
        while (i < n && isDigit(src[i])) num += src[i++];
        if (i + 1 < n && src[i] == '.' && isDigit(src[i + 1])) {
          num += src[i++];
          while (i < n && isDigit(src[i])) num += src[i++];
        }
        pushTok(TK::Num, st, ln, num);
        continue;
      }
      if (isIdentStart(c)) {
        size_t st = i;
        int ln = line;
        string name;
        while (i < n && isIdentChar(src[i])) name += src[i++];
        pushTok(TK::Ident, st, ln, name);
        continue;
      }
      static const char* ops3[] = {"===", "!=="};
      static const char* ops2[] = {"??", "->", "=>", "==", "!=", "<=", ">=", "&&", "||", ".=", "+=", "-=", "*=", "/=", "++", "--"};
      bool matched = false;
      for (auto* o : ops3) {
        if (i + 2 < n && src.compare(i, 3, o) == 0) { size_t st = i; i += 3; pushTok(TK::Op, st, line, o); matched = true; break; }
      }
      if (!matched) {
        for (auto* o : ops2) {
          if (i + 1 < n && src.compare(i, 2, o) == 0) { size_t st = i; i += 2; pushTok(TK::Op, st, line, o); matched = true; break; }
        }
      }
      if (!matched) {
        static const string singles = "=+-*/%.!<>?:;,()[]{}&|";
        if (singles.find(c) != string::npos) { size_t st = i; i++; pushTok(TK::Op, st, line, string(1, c)); }
        else i++; // skip stray characters
      }
    }
    Token e;
    e.kind = TK::End;
    e.line = line;
    e.start = i;
    e.end = i;
    out.push_back(e);
  }

  void lexString() {
    char q = src[i];
    size_t st = i;
    int ln = line;
    i++;
    Token t;
    t.kind = TK::Str;
    t.line = ln;
    t.start = st;
    t.dq = (q == '"');
    string cur;
    auto flush = [&]() {
      if (!cur.empty()) { t.parts.push_back({false, cur}); cur.clear(); }
    };
    if (q == '\'') {
      string val;
      bool closed = false;
      while (i < src.size()) {
        char c = src[i];
        if (c == '\\' && i + 1 < src.size()) {
          char e = src[i + 1];
          if (e == '\'' || e == '\\') { val += e; i += 2; continue; }
          val += c;
          i++;
          continue;
        }
        if (c == '\'') { i++; closed = true; break; }
        if (c == '\n') break;
        val += c;
        i++;
      }
      if (!closed) t.unterminated = true;
      t.text = val;
      t.parts.push_back({false, val});
      t.end = i;
      out.push_back(std::move(t));
      return;
    }
    bool closed = false;
    while (i < src.size()) {
      char c = src[i];
      if (c == '\\' && i + 1 < src.size()) {
        char e = src[i + 1];
        if (e == 'n') { cur += '\n'; i += 2; continue; }
        if (e == 't') { cur += '\t'; i += 2; continue; }
        if (e == 'r') { cur += '\r'; i += 2; continue; }
        if (e == '"' || e == '\\' || e == '$') { cur += e; i += 2; continue; }
        cur += c;
        i++;
        continue;
      }
      if (c == '$' && i + 1 < src.size() && isIdentStart(src[i + 1])) {
        flush();
        i++;
        string name;
        while (i < src.size() && isIdentChar(src[i])) name += src[i++];
        t.parts.push_back({true, name});
        continue;
      }
      if (c == '{' && i + 2 < src.size() && src[i + 1] == '$' && isIdentStart(src[i + 2])) {
        size_t j = i + 2;
        string name;
        while (j < src.size() && isIdentChar(src[j])) name += src[j++];
        if (j < src.size() && src[j] == '}') { flush(); t.parts.push_back({true, name}); i = j + 1; continue; }
      }
      if (c == '"') { i++; closed = true; break; }
      if (c == '\n') { line++; cur += '\n'; i++; continue; }
      cur += c;
      i++;
    }
    if (!closed) t.unterminated = true;
    flush();
    t.end = i;
    bool anyVar = false;
    for (auto& p : t.parts) if (p.isVar) anyVar = true;
    t.hasInterp = anyVar;
    if (!anyVar) for (auto& p : t.parts) t.text += p.text;
    out.push_back(std::move(t));
  }
};

// ---------- AST ----------
struct ParseError { int line = 1; string message; string en; string zhHans; string zhHant; };

enum class EK { Name, Lit, Var, Index, Unary, Binary, Assign, Call, Method, Prop, New, Arr, Ternary, Interp };

struct ArrItem { int key = -1, val = -1; };

struct Expr {
  EK kind = EK::Lit;
  int line = 1;
  size_t start = 0, end = 0;
  string text;
  double num = 0;
  int lit = 0;        // 1 string, 2 number, 3 bool, 4 null
  bool bval = false;
  int a = -1, b = -1, c = -1;
  vector<int> args;
  vector<string> texts;
  vector<ArrItem> items;
};

enum class SK { Expr, Echo, If, While, Return, Function, Block };

struct Stmt {
  SK kind = SK::Expr;
  int line = 1;
  size_t start = 0, end = 0;
  int a = -1, b = -1, c = -1;
  vector<int> args;
  vector<int> body;
  string name;
  vector<string> params;
};

struct Parser {
  const string& src;
  vector<Token> toks;
  size_t p = 0;
  vector<Expr> exprs;
  vector<Stmt> stmts;
  vector<ParseError> errors;
  int root = -1;

  Parser(const string& s, vector<Token>&& t) : src(s), toks(std::move(t)) {}

  const Token& cur() const { return toks[p < toks.size() ? p : toks.size() - 1]; }
  const Token& prev() const { return toks[p > 0 ? p - 1 : 0]; }
  bool atEnd() const { return cur().kind == TK::End; }
  int curLine() const { return cur().line; }
  void adv() { if (p + 1 < toks.size()) p++; }
  bool isOp(const char* o) const { return cur().kind == TK::Op && cur().text == o; }
  bool isKw(const char* k) const { return cur().kind == TK::Ident && lower(cur().text) == k; }
  bool matchOp(const char* o) { if (isOp(o)) { adv(); return true; } return false; }
  bool matchKw(const char* k) { if (isKw(k)) { adv(); return true; } return false; }

  void err(int line, const string& msg, const string& en, const string& hans, const string& hant) {
    if (errors.size() < 10) errors.push_back({line, msg, en, hans, hant});
  }

  int mkExpr(EK k, int line, size_t start) {
    Expr e;
    e.kind = k;
    e.line = line;
    e.start = start;
    exprs.push_back(std::move(e));
    return (int)exprs.size() - 1;
  }
  int mkLit(int line, size_t start, size_t end, int lit, const string& text, double num, bool bv) {
    int i = mkExpr(EK::Lit, line, start);
    exprs[i].end = end;
    exprs[i].lit = lit;
    exprs[i].text = text;
    exprs[i].num = num;
    exprs[i].bval = bv;
    return i;
  }
  int mkStmt(SK k, int line, size_t start) {
    Stmt s;
    s.kind = k;
    s.line = line;
    s.start = start;
    stmts.push_back(std::move(s));
    return (int)stmts.size() - 1;
  }
  int placeholder(int line, size_t st) { return mkLit(line, st, st, 4, "", 0, false); }
  string slice(int e) const { auto& x = exprs[e]; if (x.end <= x.start || x.end > src.size()) return ""; return collapseWs(src.substr(x.start, x.end - x.start)); }

  int mkBinary(const string& op, int line, size_t st, size_t en, int a, int b) {
    Expr e;
    e.kind = EK::Binary;
    e.line = line;
    e.start = st;
    e.end = en;
    e.text = op;
    e.a = a;
    e.b = b;
    exprs.push_back(std::move(e));
    return (int)exprs.size() - 1;
  }

  // ---------- statements ----------
  void parseProgram() {
    int prog = mkStmt(SK::Block, 1, 0);
    while (!atEnd()) {
      size_t before = p;
      int s = parseStatement();
      if (s >= 0) stmts[prog].body.push_back(s);
      if (p == before) adv();
    }
    stmts[prog].end = src.size();
    root = prog;
  }

  void skipConstruct() {
    int depth = 0;
    size_t guard = 0;
    while (!atEnd() && guard++ < 5000) {
      if (isOp("{")) { depth++; adv(); continue; }
      if (isOp("}")) {
        if (depth == 0) return;
        depth--;
        adv();
        if (depth == 0) { matchOp(";"); return; }
        continue;
      }
      if (depth == 0 && isOp(";")) { adv(); return; }
      adv();
    }
  }

  int parseStatement() {
    if (atEnd()) return -1;
    if (matchOp(";")) return -1;
    if (isOp("}")) { err(curLine(), "Unexpected '}'", "This } doesn't close anything — check the braces above.", "这个 } 没有对应的左括号——检查一下上面的花括号配对。", "這個 } 沒有任何對應的左括號——檢查一下上面的括號配對。"); adv(); return -1; }
    if (isOp("{")) return parseBlock();
    if (cur().kind == TK::Ident) {
      string kw = lower(cur().text);
      if (kw == "if") return parseIf(true);
      if (kw == "echo") return parseEcho();
      if (kw == "while") return parseWhile();
      if (kw == "function") return parseFunction();
      if (kw == "return") return parseReturn();
      if (kw == "else" || kw == "elseif") {
        err(curLine(), "Unexpected " + kw, "This " + kw + " has no matching if above it.", "这个 " + kw + " 上面没有对应的 if。", "這個 " + kw + " 上方沒有對應的 if。");
        adv();
        return -1;
      }
      if (kw == "foreach" || kw == "for" || kw == "switch" || kw == "do" || kw == "try" || kw == "catch" || kw == "class" || kw == "include" || kw == "require" || kw == "global" || kw == "static" || kw == "break" || kw == "continue") {
        err(curLine(), "Unsupported construct: " + kw,
            "This sandbox simulates if / while / function — " + kw + " isn't supported yet. Try one of the presets for a full tour.",
            "这个沙箱模拟的是 if / while / function——暂时不支持 " + kw + "。可以先看看预设示例，走一遍完整流程。",
            "這個沙箱模擬的是 if / while / function——暫時不支援 " + kw + "。可以先看看預設範例，走一遍完整流程。");
        adv();
        skipConstruct();
        return -1;
      }
      if (kw == "print") {
        // treat print as echo of a single expression
        int line = curLine();
        size_t st = cur().start;
        adv();
        int s = mkStmt(SK::Echo, line, st);
        stmts[s].args.push_back(parseExpression());
        expectSemicolon(line);
        stmts[s].end = prev().end;
        return s;
      }
    }
    int line = curLine();
    size_t st = cur().start;
    int e = parseExpression();
    expectSemicolon(line);
    int s = mkStmt(SK::Expr, line, st);
    stmts[s].a = e;
    stmts[s].end = prev().end;
    return s;
  }

  int parseBlock() {
    int line = curLine();
    size_t st = cur().start;
    matchOp("{");
    int b = mkStmt(SK::Block, line, st);
    size_t guard = 0;
    while (!atEnd() && !isOp("}") && guard++ < 5000) {
      if (matchOp(";")) continue;
      size_t before = p;
      int s = parseStatement();
      if (s >= 0) stmts[b].body.push_back(s);
      if (p == before) adv();
    }
    if (matchOp("}")) stmts[b].end = prev().end;
    else { stmts[b].end = prev().end; err(curLine(), "Missing '}'", "Add a } to close the block that starts on line " + std::to_string(line) + ".", "加一个 } 来闭合从第 " + std::to_string(line) + " 行开始的代码块。", "加上一個 } 來關閉從第 " + std::to_string(line) + " 行開始的區塊。"); }
    return b;
  }

  int parseIf(bool consumeKw) {
    int line = curLine();
    size_t st = cur().start;
    if (consumeKw) adv();
    if (!matchOp("(")) err(line, "Expected '(' after if", "Add a ( right after if — the condition goes inside it.", "在 if 后面加一个 (——条件表达式写在括号里。", "在 if 後面加上一個 (——條件運算式寫在括號裡。");
    int test = parseExpression();
    if (!matchOp(")")) err(curLine(), "Expected ')'", "I expected a ) to close the if condition that starts on line " + std::to_string(line) + ".", "这里需要一个 ) 来闭合第 " + std::to_string(line) + " 行开始的 if 条件。", "這裡需要一個 ) 來關閉第 " + std::to_string(line) + " 行開始的 if 條件。");
    int cons = -1;
    if (!atEnd() && !isKw("else") && !isKw("elseif") && !isOp("}")) cons = parseStatement();
    if (cons < 0) cons = mkStmt(SK::Block, line, st);
    int alt = -1;
    if (isKw("elseif")) alt = parseIf(true);
    else if (isKw("else")) {
      adv();
      if (isKw("if")) alt = parseIf(true);
      else alt = parseStatement();
    }
    int s = mkStmt(SK::If, line, st);
    stmts[s].a = test;
    stmts[s].b = cons;
    stmts[s].c = alt;
    stmts[s].end = prev().end;
    return s;
  }

  int parseEcho() {
    int line = curLine();
    size_t st = cur().start;
    adv();
    int s = mkStmt(SK::Echo, line, st);
    if (!atEnd() && !isOp(";") && !isOp("}")) {
      stmts[s].args.push_back(parseExpression());
      while (matchOp(",")) stmts[s].args.push_back(parseExpression());
    }
    expectSemicolon(line);
    stmts[s].end = prev().end;
    return s;
  }

  int parseWhile() {
    int line = curLine();
    size_t st = cur().start;
    adv();
    if (!matchOp("(")) err(line, "Expected '(' after while", "Add a ( right after while — the condition goes inside it.", "在 while 后面加一个 (——条件表达式写在括号里。", "在 while 後面加上一個 (——條件運算式寫在括號裡。");
    int test = parseExpression();
    if (!matchOp(")")) err(curLine(), "Expected ')'", "I expected a ) to close the while condition on line " + std::to_string(line) + ".", "这里需要一个 ) 来闭合第 " + std::to_string(line) + " 行的 while 条件。", "這裡需要一個 ) 來關閉第 " + std::to_string(line) + " 行的 while 條件。");
    int body = -1;
    if (!atEnd()) body = parseStatement();
    if (body < 0) body = mkStmt(SK::Block, line, st);
    int s = mkStmt(SK::While, line, st);
    stmts[s].a = test;
    stmts[s].b = body;
    stmts[s].end = prev().end;
    return s;
  }

  int parseFunction() {
    int line = curLine();
    size_t st = cur().start;
    adv();
    string name;
    if (cur().kind == TK::Ident) { name = cur().text; adv(); }
    else err(curLine(), "Expected a function name", "Give the function a name, like function clean($value) { ... }.", "给函数起个名字，例如 function clean($value) { ... }。", "替函式取個名字，例如 function clean($value) { ... }。");
    if (!matchOp("(")) err(line, "Expected '('", "Add ( after the function name.", "在函数名后面加一个 (。", "在函式名稱後面加上一個 (。");
    vector<string> params;
    size_t guard = 0;
    while (!atEnd() && !isOp(")") && guard++ < 200) {
      if (cur().kind == TK::Var) { params.push_back(cur().text); adv(); if (matchOp("=")) { parseExpression(); } if (matchOp(",")) continue; }
      else if (matchOp(",")) continue;
      else adv();
    }
    matchOp(")");
    if (matchOp(":")) { if (cur().kind == TK::Ident) adv(); }
    int body = parseBlock();
    int s = mkStmt(SK::Function, line, st);
    stmts[s].name = name;
    stmts[s].params = params;
    stmts[s].a = body;
    stmts[s].end = prev().end;
    return s;
  }

  int parseReturn() {
    int line = curLine();
    size_t st = cur().start;
    adv();
    int s = mkStmt(SK::Return, line, st);
    if (!atEnd() && !isOp(";") && !isOp("}")) stmts[s].a = parseExpression();
    expectSemicolon(line);
    stmts[s].end = prev().end;
    return s;
  }

  void expectSemicolon(int line) {
    if (matchOp(";")) return;
    if (atEnd()) { err(line, "Expected ';'", "Add a ; at the end of line " + std::to_string(line) + ".", "在第 " + std::to_string(line) + " 行末尾加一个 ;。", "在第 " + std::to_string(line) + " 行結尾加上一個 ;。"); return; }
    if (isOp("}")) { err(line, "Expected ';'", "Line " + std::to_string(line) + " is missing a ; before this }.", "第 " + std::to_string(line) + " 行在 } 之前少了一个 ;。", "第 " + std::to_string(line) + " 行在 } 之前少了一個 ;。"); return; }
    if (curLine() > line) { err(line, "Expected ';'", "Line " + std::to_string(line) + " is missing a ; at the end.", "第 " + std::to_string(line) + " 行末尾少了一个 ;。", "第 " + std::to_string(line) + " 行結尾少了一個 ;。"); return; }
    err(curLine(), "Expected ';'", "I expected a ; after the statement on line " + std::to_string(line) + ".", "第 " + std::to_string(line) + " 行的语句后面需要一个 ;。", "第 " + std::to_string(line) + " 行的語句後面需要一個 ;。");
  }

  // ---------- expressions ----------
  int parseExpression() { return parseAssignment(); }

  int parseAssignment() {
    int left = parseTernary();
    if (cur().kind == TK::Op) {
      const string o = cur().text;
      if (o == "=" || o == ".=" || o == "+=" || o == "-=" || o == "*=" || o == "/=") {
        int line = exprs[left].line;
        size_t st = exprs[left].start;
        adv();
        int right = parseAssignment();
        EK lk = exprs[left].kind;
        if (lk != EK::Var && lk != EK::Index && lk != EK::Prop) {
          err(line, "Invalid assignment target", "Only a variable or an array slot can be assigned to — e.g. $name = ... or $list['key'] = ...", "只有变量或数组槽位可以被赋值——例如 $name = ... 或 $list['key'] = ...", "只有變數或陣列項目可以被指派——例如 $name = ... 或 $list['key'] = ...");
        }
        if (o == "=" && exprs[right].kind == EK::Name) {
          // handled as unknown-word hint later; nothing to do here
        }
        Expr e;
        e.kind = EK::Assign;
        e.line = line;
        e.start = st;
        e.end = exprs[right].end;
        e.text = o;
        e.a = left;
        e.b = right;
        exprs.push_back(std::move(e));
        return (int)exprs.size() - 1;
      }
    }
    return left;
  }

  int parseTernary() {
    int c = parseNullCoalesce();
    if (isOp("?")) {
      int line = exprs[c].line;
      size_t st = exprs[c].start;
      adv();
      int cons = -1;
      if (!isOp(":")) cons = parseExpression();
      if (!matchOp(":")) err(curLine(), "Expected ':'", "Add : and the value to use when the condition is false.", "加上 : 以及条件不成立时要使用的值。", "加上 : 以及條件不成立時要使用的值。");
      int alt = parseTernary();
      Expr e;
      e.kind = EK::Ternary;
      e.line = line;
      e.start = st;
      e.end = exprs[alt].end;
      e.a = c;
      e.b = cons;
      e.c = alt;
      exprs.push_back(std::move(e));
      return (int)exprs.size() - 1;
    }
    return c;
  }

  int parseNullCoalesce() {
    int l = parseOr();
    if (isOp("??")) {
      int line = exprs[l].line;
      size_t st = exprs[l].start;
      adv();
      int r = parseNullCoalesce();
      return mkBinary("??", line, st, exprs[r].end, l, r);
    }
    return l;
  }

  int parseOr() {
    int l = parseAnd();
    while (isOp("||") || isKw("or")) {
      int line = exprs[l].line;
      size_t st = exprs[l].start;
      adv();
      int r = parseAnd();
      l = mkBinary("||", line, st, exprs[r].end, l, r);
    }
    return l;
  }

  int parseAnd() {
    int l = parseEquality();
    while (isOp("&&") || isKw("and")) {
      int line = exprs[l].line;
      size_t st = exprs[l].start;
      adv();
      int r = parseEquality();
      l = mkBinary("&&", line, st, exprs[r].end, l, r);
    }
    return l;
  }

  int parseEquality() {
    int l = parseComparison();
    while (isOp("==") || isOp("!=") || isOp("===") || isOp("!==")) {
      string op = cur().text;
      int line = exprs[l].line;
      size_t st = exprs[l].start;
      adv();
      int r = parseComparison();
      l = mkBinary(op, line, st, exprs[r].end, l, r);
    }
    return l;
  }

  int parseComparison() {
    int l = parseConcat();
    while (isOp("<") || isOp(">") || isOp("<=") || isOp(">=")) {
      string op = cur().text;
      int line = exprs[l].line;
      size_t st = exprs[l].start;
      adv();
      int r = parseConcat();
      l = mkBinary(op, line, st, exprs[r].end, l, r);
    }
    return l;
  }

  int parseConcat() {
    int l = parseAdditive();
    while (isOp(".")) {
      int line = exprs[l].line;
      size_t st = exprs[l].start;
      adv();
      int r = parseAdditive();
      l = mkBinary(".", line, st, exprs[r].end, l, r);
    }
    return l;
  }

  int parseAdditive() {
    int l = parseMultiplicative();
    while (isOp("+") || isOp("-")) {
      string op = cur().text;
      int line = exprs[l].line;
      size_t st = exprs[l].start;
      adv();
      int r = parseMultiplicative();
      l = mkBinary(op, line, st, exprs[r].end, l, r);
    }
    return l;
  }

  int parseMultiplicative() {
    int l = parseUnary();
    while (isOp("*") || isOp("/") || isOp("%")) {
      string op = cur().text;
      int line = exprs[l].line;
      size_t st = exprs[l].start;
      adv();
      int r = parseUnary();
      l = mkBinary(op, line, st, exprs[r].end, l, r);
    }
    return l;
  }

  int parseUnary() {
    if (isOp("!") || isOp("-") || isOp("+")) {
      string op = cur().text;
      int line = curLine();
      size_t st = cur().start;
      adv();
      int arg = parseUnary();
      Expr e;
      e.kind = EK::Unary;
      e.line = line;
      e.start = st;
      e.end = exprs[arg].end;
      e.text = op;
      e.a = arg;
      exprs.push_back(std::move(e));
      return (int)exprs.size() - 1;
    }
    return parsePostfix();
  }

  vector<int> parseArgs(const char* close) {
    vector<int> args;
    size_t guard = 0;
    while (!atEnd() && !isOp(close) && guard++ < 500) {
      size_t before = p;
      int a = parseExpression();
      args.push_back(a);
      if (matchOp(",")) continue;
      if (isOp(close)) break;
      err(curLine(), "Expected ',' or closing bracket", "I expected a comma or " + string(close) + " in the argument list.", "参数列表里需要一个逗号或 " + string(close) + "。", "引數清單裡需要一個逗號或 " + string(close) + "。");
      while (!atEnd() && !isOp(",") && !isOp(close) && !isOp(";") && !isOp("}")) adv();
      if (matchOp(",")) continue;
      if (isOp(";") || isOp("}")) break;
      if (p == before) adv();
    }
    if (isOp(close)) adv();
    else err(curLine(), "Missing closing bracket", "Add " + string(close) + " to close this list.", "加上 " + string(close) + " 来闭合这个列表。", "加上 " + string(close) + " 來關閉這個清單。");
    return args;
  }

  int parsePostfix() {
    int e = parsePrimary();
    while (true) {
      if (isOp("(")) {
        int line = exprs[e].line;
        size_t st = exprs[e].start;
        adv();
        vector<int> args = parseArgs(")");
        if (exprs[e].kind == EK::Name) {
          Expr c;
          c.kind = EK::Call;
          c.line = line;
          c.start = st;
          c.end = prev().end;
          c.text = exprs[e].text;
          c.args = args;
          exprs.push_back(std::move(c));
          e = (int)exprs.size() - 1;
        } else if (exprs[e].kind == EK::Var) {
          err(line, "Variable function call", "Calling a variable as a function isn't simulated — call the function by name, like trim($x).", "沙箱不支持把变量当函数调用——请直接写函数名，例如 trim($x)。", "沙箱不支援把變數當成函式呼叫——請直接寫函式名稱，例如 trim($x)。");
          Expr c;
          c.kind = EK::Call;
          c.line = line;
          c.start = st;
          c.end = prev().end;
          c.text = "";
          c.args = args;
          exprs.push_back(std::move(c));
          e = (int)exprs.size() - 1;
        } else {
          err(line, "Not callable", "This value can't be called like a function.", "这个值不能像函数一样调用。", "這個值不能像函式一樣呼叫。");
        }
      } else if (isOp("[")) {
        int line = exprs[e].line;
        size_t st = exprs[e].start;
        adv();
        int idx = parseExpression();
        if (!matchOp("]")) err(curLine(), "Expected ']'", "Add ] after the array key to close it.", "在数组键后面加 ] 来闭合。", "在陣列索引鍵後面加上 ] 來關閉。");
        Expr ix;
        ix.kind = EK::Index;
        ix.line = line;
        ix.start = st;
        ix.end = prev().end;
        ix.a = e;
        ix.b = idx;
        exprs.push_back(std::move(ix));
        e = (int)exprs.size() - 1;
      } else if (isOp("->")) {
        int line = exprs[e].line;
        size_t st = exprs[e].start;
        adv();
        if (cur().kind != TK::Ident) {
          err(curLine(), "Expected a name after ->", "Add the property or method name after -> (for example ->connect_error).", "在 -> 后面写上属性或方法名（例如 ->connect_error）。", "在 -> 後面寫上屬性或方法名稱（例如 ->connect_error）。");
          break;
        }
        string name = cur().text;
        adv();
        if (isOp("(")) {
          adv();
          vector<int> args = parseArgs(")");
          Expr m;
          m.kind = EK::Method;
          m.line = line;
          m.start = st;
          m.end = prev().end;
          m.text = name;
          m.a = e;
          m.args = args;
          exprs.push_back(std::move(m));
          e = (int)exprs.size() - 1;
        } else {
          Expr m;
          m.kind = EK::Prop;
          m.line = line;
          m.start = st;
          m.end = prev().end;
          m.text = name;
          m.a = e;
          exprs.push_back(std::move(m));
          e = (int)exprs.size() - 1;
        }
      } else break;
    }
    if (exprs[e].kind == EK::Name) {
      string name = exprs[e].text;
      err(exprs[e].line, "Unknown word '" + name + "'",
          "I don't know '" + name + "'. In PHP variables start with $ (" + "$" + name + ") and function calls need parentheses (" + name + "()).",
          "我不认识 '" + name + "'。PHP 变量要以 $ 开头（$" + name + "），函数调用要带括号（" + name + "()）。",
          "我不認識 '" + name + "'。PHP 變數要以 $ 開頭（$" + name + "），函式呼叫要帶括號（" + name + "()）。");
    }
    return e;
  }

  int parseArrayLit(const char* close, int line, size_t st) {
    int e = mkExpr(EK::Arr, line, st);
    size_t guard = 0;
    while (!atEnd() && !isOp(close) && guard++ < 500) {
      size_t before = p;
      int first = parseExpression();
      if (matchOp("=>")) {
        int val = parseExpression();
        exprs[e].items.push_back({first, val});
      } else {
        exprs[e].items.push_back({-1, first});
      }
      if (matchOp(",")) continue;
      if (isOp(close)) break;
      err(curLine(), "Expected ',' or closing bracket", "I expected a comma or a closing bracket in the array.", "数组里需要一个逗号或右括号。", "陣列裡需要一個逗號或右括號。");
      while (!atEnd() && !isOp(",") && !isOp(close) && !isOp(";")) adv();
      if (matchOp(",")) continue;
      if (isOp(";")) break;
      if (p == before) adv();
    }
    if (isOp(close)) { exprs[e].end = cur().end; adv(); }
    else { exprs[e].end = prev().end; err(curLine(), "Missing closing bracket", "Add the closing bracket to finish the array.", "加上右括号来闭合数组。", "加上右括號來關閉陣列。"); }
    return e;
  }

  int parsePrimary() {
    const Token t = cur();
    if (t.kind == TK::Num) {
      adv();
      double v = std::strtod(t.text.c_str(), nullptr);
      return mkLit(t.line, t.start, t.end, 2, t.text, v, false);
    }
    if (t.kind == TK::Str) {
      adv();
      if (t.unterminated) err(t.line, "Unterminated string", "A string on line " + std::to_string(t.line) + " is missing its closing quote.", "第 " + std::to_string(t.line) + " 行的字符串缺少结尾的引号。", "第 " + std::to_string(t.line) + " 行的字串缺少結尾的引號。");
      if (!t.hasInterp) return mkLit(t.line, t.start, t.end, 1, t.text, 0, false);
      int e = mkExpr(EK::Interp, t.line, t.start);
      exprs[e].end = t.end;
      string curText;
      for (auto& part : t.parts) {
        if (!part.isVar) curText += part.text;
        else {
          exprs[e].texts.push_back(curText);
          curText.clear();
          Expr v;
          v.kind = EK::Var;
          v.line = t.line;
          v.start = t.start;
          v.end = t.end;
          v.text = part.text;
          exprs.push_back(std::move(v));
          exprs[e].args.push_back((int)exprs.size() - 1);
        }
      }
      exprs[e].texts.push_back(curText);
      return e;
    }
    if (t.kind == TK::Var) {
      adv();
      int e = mkExpr(EK::Var, t.line, t.start);
      exprs[e].end = t.end;
      exprs[e].text = t.text;
      return e;
    }
    if (t.kind == TK::Ident) {
      string low = lower(t.text);
      if (low == "true" || low == "false" || low == "null") {
        adv();
        return mkLit(t.line, t.start, t.end, low == "null" ? 4 : 3, low, 0, low == "true");
      }
      if (low == "new") {
        adv();
        string cls = "mysqli";
        if (cur().kind == TK::Ident) { cls = cur().text; adv(); }
        else err(curLine(), "Expected a class name after new", "Write the class after new — for example new mysqli(...).", "在 new 后面写类名——例如 new mysqli(...)。", "在 new 後面寫上類別名稱——例如 new mysqli(...)。");
        vector<int> args;
        if (matchOp("(")) args = parseArgs(")");
        else err(curLine(), "Expected '('", "Add parentheses after the class name, like new mysqli(host, user, pass, db).", "在类名后面加上括号，例如 new mysqli(host, user, pass, db)。", "在類別名稱後面加上括號，例如 new mysqli(host, user, pass, db)。");
        Expr e;
        e.kind = EK::New;
        e.line = t.line;
        e.start = t.start;
        e.end = prev().end;
        e.text = cls;
        e.args = args;
        exprs.push_back(std::move(e));
        return (int)exprs.size() - 1;
      }
      if (low == "array" && p + 1 < toks.size() && toks[p + 1].kind == TK::Op && toks[p + 1].text == "(") {
        adv();
        adv();
        return parseArrayLit(")", t.line, t.start);
      }
      adv();
      Expr e;
      e.kind = EK::Name;
      e.line = t.line;
      e.start = t.start;
      e.end = t.end;
      e.text = t.text;
      exprs.push_back(std::move(e));
      return (int)exprs.size() - 1;
    }
    if (isOp("(")) {
      int line = curLine();
      size_t st = cur().start;
      adv();
      int e = parseExpression();
      if (!matchOp(")")) err(curLine(), "Expected ')'", "Add ) to close the expression that starts on line " + std::to_string(line) + ".", "加一个 ) 来闭合第 " + std::to_string(line) + " 行开始的表达式。", "加上一個 ) 來關閉第 " + std::to_string(line) + " 行開始的運算式。");
      return e;
    }
    if (isOp("[")) {
      int line = curLine();
      size_t st = cur().start;
      adv();
      return parseArrayLit("]", line, st);
    }
    int line = curLine();
    size_t st = cur().start;
    string tokText = cur().text;
    if (!atEnd()) {
      err(line, "Unexpected token '" + tokText + "'",
          "I can't read the '" + (tokText.empty() ? string("?") : tokText) + "' on line " + std::to_string(line) + ". Check for a typo or a missing ; above it.",
          "我看不懂第 " + std::to_string(line) + " 行的 '" + (tokText.empty() ? string("?") : tokText) + "'。检查一下拼写，或者上一行是不是少了 ;。",
          "我看不懂第 " + std::to_string(line) + " 行的 '" + (tokText.empty() ? string("?") : tokText) + "'。檢查一下拼字，或是上一行是不是少了 ;。");
      adv();
    }
    return placeholder(line, st);
  }
};

} // namespace pfs

namespace pfs {

// ---------- runtime values ----------
struct Arr;
struct Value {
  enum VT { Null, Bool, Num, Str, ArrT, Conn, Stmt } t = Null;
  bool b = false;
  double n = 0;
  string s;
  std::shared_ptr<Arr> arr;
  int obj = -1;
};
struct Arr {
  vector<string> keys;
  vector<Value> vals;
  int find(const string& k) const { for (size_t i = 0; i < keys.size(); ++i) if (keys[i] == k) return (int)i; return -1; }
  bool has(const string& k) const { return find(k) >= 0; }
  Value get(const string& k) const { int i = find(k); return i < 0 ? Value() : vals[i]; }
  void set(const string& k, const Value& v) { int i = find(k); if (i >= 0) vals[i] = v; else { keys.push_back(k); vals.push_back(v); } }
};
static Value vNull() { return Value(); }
static Value vBool(bool b) { Value v; v.t = Value::Bool; v.b = b; return v; }
static Value vNum(double n) { Value v; v.t = Value::Num; v.n = n; return v; }
static Value vStr(const string& s) { Value v; v.t = Value::Str; v.s = s; return v; }
static Value vArr() { Value v; v.t = Value::ArrT; v.arr = std::make_shared<Arr>(); return v; }
static Value vArrOf(std::shared_ptr<Arr> a) { Value v; v.t = Value::ArrT; v.arr = a; return v; }

struct DbConn { bool connected = false; bool closed = false; int errno = 0; string error, host, user, db; };
struct SqlSlot { bool filled = false; char type = 's'; string value; };
struct PreparedStmt { int conn = -1; string sql; vector<SqlSlot> slots; bool executed = false; bool closed = false; string table; vector<string> columns; };

struct Bi { string en, zhHans, zhHant; };
static string biJson(const Bi& b) {
  return "{\"en\":" + jq(b.en) + ",\"zhHans\":" + jq(b.zhHans) + ",\"zhHant\":" + jq(b.zhHant) + "}";
}
struct CookieItem { string name, value, ttl; bool session = false; bool pending = false; };
struct FilterStage { string fn, raw, out, removed, arg; int line = 0; bool done = false; };
struct GateCheck { string condition, status, detail; int line = 0; };
struct SessionSlot { string key, value; };

struct StepCtx {
  int line = 1;
  vector<string> actions;
  vector<std::pair<string, string>> writes;
  vector<string> nodes;
  bool hasOverride = false;
  string kindOverride;
  Bi override_;
  bool hasTip = false;
  Bi tip;
  bool hasError = false;
  string errEn, errZhHans, errZhHant;
};

static const double NOW_TS = 1797900000.0; // fixed virtual clock for deterministic cookies

static string jsonStrArray(const vector<string>& v) {
  string r = "[";
  for (size_t i = 0; i < v.size(); ++i) { if (i) r += ","; r += jq(v[i]); }
  return r + "]";
}
static string trimBoth(const string& s) {
  size_t a = 0, b = s.size();
  while (a < b && (s[a] == ' ' || s[a] == '\t' || s[a] == '\n' || s[a] == '\r')) a++;
  while (b > a && (s[b - 1] == ' ' || s[b - 1] == '\t' || s[b - 1] == '\n' || s[b - 1] == '\r')) b--;
  return s.substr(a, b - a);
}
static string trimLeft(const string& s) {
  size_t a = 0;
  while (a < s.size() && (s[a] == ' ' || s[a] == '\t' || s[a] == '\n' || s[a] == '\r')) a++;
  return s.substr(a);
}
static string trimRight(const string& s) {
  size_t b = s.size();
  while (b > 0 && (s[b - 1] == ' ' || s[b - 1] == '\t' || s[b - 1] == '\n' || s[b - 1] == '\r')) b--;
  return s.substr(0, b);
}
static string htmlEscape(const string& s) {
  string r;
  for (char c : s) {
    switch (c) {
      case '&': r += "&amp;"; break;
      case '<': r += "&lt;"; break;
      case '>': r += "&gt;"; break;
      case '"': r += "&quot;"; break;
      case '\'': r += "&#039;"; break;
      default: r += c;
    }
  }
  return r;
}
static bool isNumericStr(const string& s) {
  string t = trimBoth(s);
  if (t.empty()) return false;
  char* end = nullptr;
  std::strtod(t.c_str(), &end);
  return end && *end == 0;
}
static string urlEncode(const string& s) {
  string r;
  for (unsigned char c : s) {
    if ((c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9') || c == '-' || c == '_' || c == '.' || c == '~') r += (char)c;
    else { char b[8]; snprintf(b, sizeof(b), "%%%02X", c); r += b; }
  }
  return r;
}
static string humanTtl(double secs) {
  long s = (long)secs;
  if (s <= 0) return "expired";
  if (s % 86400 == 0) return std::to_string(s / 86400) + (s / 86400 == 1 ? " day" : " days");
  if (s % 3600 == 0) return std::to_string(s / 3600) + (s / 3600 == 1 ? " hour" : " hours");
  if (s % 60 == 0) return std::to_string(s / 60) + (s / 60 == 1 ? " minute" : " minutes");
  return std::to_string(s) + (s == 1 ? " second" : " seconds");
}

// ---------- tiny SQL helpers ----------
static string trimCopy(const string& s) { return trimBoth(s); }

static string unquoteSql(const string& raw) {
  string s = trimCopy(raw);
  if (s.size() >= 2 && s.front() == '\'' && s.back() == '\'') {
    string r;
    for (size_t i = 1; i + 1 < s.size(); ++i) {
      char c = s[i];
      if (c == '\\' && i + 2 < s.size()) {
        char n = s[i + 1];
        if (n == '\'' || n == '\\') { r += n; i++; continue; }
        if (n == 'n') { r += '\n'; i++; continue; }
      }
      if (c == '\'' && i + 2 < s.size() && s[i + 1] == '\'') { r += '\''; i++; continue; }
      r += c;
    }
    return r;
  }
  return s;
}

static vector<string> splitSqlList(const string& s) {
  vector<string> out;
  string cur;
  bool inq = false;
  for (size_t i = 0; i < s.size(); ++i) {
    char c = s[i];
    if (inq) {
      cur += c;
      if (c == '\\' && i + 1 < s.size()) cur += s[++i];
      else if (c == '\'') inq = false;
    } else {
      if (c == '\'') { inq = true; cur += c; }
      else if (c == ',') { out.push_back(trimCopy(cur)); cur.clear(); }
      else cur += c;
    }
  }
  if (!trimCopy(cur).empty()) out.push_back(trimCopy(cur));
  return out;
}

struct ParsedInsert { bool ok = false; string table; vector<string> columns; vector<string> values; };

static ParsedInsert parseInsertSql(const string& sql) {
  ParsedInsert r;
  string low = lower(sql);
  size_t k = low.find("insert");
  if (k == string::npos) return r;
  size_t into = low.find("into", k);
  if (into == string::npos) return r;
  size_t pos = into + 4;
  while (pos < sql.size() && (sql[pos] == ' ' || sql[pos] == '\t' || sql[pos] == '\n' || sql[pos] == '\r')) pos++;
  size_t ts = pos;
  while (pos < sql.size() && (isalnum((unsigned char)sql[pos]) || sql[pos] == '_' || sql[pos] == '`')) pos++;
  string table = sql.substr(ts, pos - ts);
  while (!table.empty() && table.front() == '`') table.erase(table.begin());
  while (!table.empty() && table.back() == '`') table.pop_back();
  if (table.empty()) return r;
  r.table = table;
  size_t lp = sql.find('(', pos);
  size_t rp = (lp == string::npos) ? string::npos : sql.find(')', lp);
  if (lp == string::npos || rp == string::npos) return r;
  r.columns = splitSqlList(sql.substr(lp + 1, rp - lp - 1));
  size_t vpos = low.find("values", rp);
  if (vpos == string::npos) return r;
  size_t lp2 = sql.find('(', vpos);
  size_t rp2 = sql.rfind(')');
  if (lp2 == string::npos || rp2 == string::npos || rp2 <= lp2) return r;
  auto valsRaw = splitSqlList(sql.substr(lp2 + 1, rp2 - lp2 - 1));
  for (auto& vr : valsRaw) r.values.push_back(unquoteSql(vr));
  r.ok = true;
  return r;
}

static int countPlaceholders(const string& sql) {
  int n = 0;
  bool inq = false;
  for (size_t i = 0; i < sql.size(); ++i) {
    char c = sql[i];
    if (inq) {
      if (c == '\\') i++;
      else if (c == '\'') inq = false;
    } else {
      if (c == '\'') inq = true;
      else if (c == '?') n++;
    }
  }
  return n;
}

static string quoteDisplay(const string& s) {
  string out = "\"";
  for (unsigned char c : s) {
    if (c == '"') out += "\\\"";
    else if (c == '\\') out += "\\\\";
    else if (c == '\n') out += "\\n";
    else if (c == '\r') out += "\\r";
    else if (c == '\t') out += "\\t";
    else out += (char)c;
  }
  out += "\"";
  return truncChars(out, 30);
}

struct Engine {
  const string& code;
  Parser& P;

  // inputs
  vector<std::pair<string, string>> getIn, postIn;
  bool flagEmptyUser = false, flagWrongDb = false;

  // superglobals
  std::shared_ptr<Arr> getA, postA, sessionA, cookieA, serverA;

  // browser + session + filter + gate
  vector<CookieItem> cookies;
  bool sessionStarted = false;
  string sessionId;
  vector<SessionSlot> sessionSlots;
  vector<FilterStage> filterStages;
  vector<GateCheck> gateChecks;

  // mock database
  string dbName = "demo_app";
  string dbTable = "users";
  vector<string> dbColumns = {"id", "name", "email"};
  vector<vector<string>> dbRows;
  string dbStatus = "idle";
  string dbError;

  // sql node
  bool sqlSpawned = false;
  string sqlText;
  vector<SqlSlot> sqlSlots;
  string sqlStatus = "idle";

  // response + server
  vector<string> outputs;
  bool responseSpawned = false;
  bool responseHalted = false;
  bool headersSent = false;
  string serverStatus = "idle";

  // objects + scopes
  vector<DbConn> conns;
  vector<PreparedStmt> stmts;
  std::map<string, int> funcs;
  vector<std::map<string, Value>> scopes;

  // steps
  vector<string> steps;
  vector<StepCtx> stack;
  std::map<string, bool> spawned;
  std::map<int, vector<string>> lineNodes;
  int lastLine = 1;

  // signals
  enum Sig { SNone, SDie, SError, SReturn } sig = SNone;
  Value returnValue;
  string dieMessage;

  Engine(const string& c, Parser& parser) : code(c), P(parser) { }

  // ---------- step context / emitters ----------
  StepCtx& ctx() { return stack.back(); }
  void noteNode(const string& id) {
    auto& c = ctx();
    if (std::find(c.nodes.begin(), c.nodes.end(), id) == c.nodes.end()) c.nodes.push_back(id);
  }
  void pushAction(const string& a) { ctx().actions.push_back(a); }
  void emitSpawn(const string& id, const string& data) {
    spawned[id] = true;
    pushAction("{\"type\":\"spawn\",\"node\":" + jq(id) + ",\"data\":" + data + "}");
    noteNode(id);
  }
  void emitUpdate(const string& id, const string& partial) {
    pushAction("{\"type\":\"update\",\"node\":" + jq(id) + ",\"data\":" + partial + "}");
    noteNode(id);
  }
  static string makeEdgeJson(const string& id, const string& from, const string& to, const string& label, const string& tone, const string& status, bool dashed, const string& sh, const string& th) {
    return "{\"id\":" + jq(id) + ",\"from\":" + jq(from) + ",\"to\":" + jq(to) + ",\"label\":" + jq(label) + ",\"tone\":" + jq(tone) + ",\"status\":" + jq(status) + ",\"dashed\":" + jbool(dashed) + ",\"sourceHandle\":" + jq(sh) + ",\"targetHandle\":" + jq(th) + "}";
  }
  void emitConnect(const string& id, const string& from, const string& to, const string& label, const string& tone, const string& status, bool dashed, const string& sh, const string& th) {
    pushAction("{\"type\":\"connect\",\"edge\":" + makeEdgeJson(id, from, to, label, tone, status, dashed, sh, th) + "}");
    noteNode(from);
    noteNode(to);
  }
  void edgeEnds(const string& edge, string& from, string& to) {
    if (edge == "http") { from = "browser"; to = "server"; }
    else if (edge == "gate-server") { from = "gate"; to = "server"; }
    else if (edge == "db-link") { from = "server"; to = "mysql"; }
    else if (edge == "prepare-link") { from = "server"; to = "sql"; }
    else if (edge == "exec-link") { from = "sql"; to = "mysql"; }
    else if (edge == "response-link") { from = "server"; to = "response"; }
    else { from = ""; to = ""; }
  }
  void emitPacket(const string& edge, const Bi& label, const string& tone, const string& dir) {
    string f, t;
    edgeEnds(edge, f, t);
    pushAction("{\"type\":\"packet\",\"edge\":" + jq(edge) + ",\"label\":" + biJson(label) + ",\"tone\":" + jq(tone) + ",\"direction\":" + jq(dir) + "}");
    if (!f.empty()) { noteNode(f); noteNode(t); }
  }
  void emitToast(const string& tone, const Bi& title, const Bi& detail) {
    pushAction("{\"type\":\"toast\",\"tone\":" + jq(tone) + ",\"title\":" + biJson(title) + ",\"detail\":" + biJson(detail) + "}");
  }
  void writeVar(const string& name, const string& val) { ctx().writes.push_back({name, val}); }
  void setExplain(const string& kind, const string& en, const string& hans, const string& hant, const string& tipEn = "", const string& tipHans = "", const string& tipHant = "") {
    auto& c = ctx();
    c.hasOverride = true;
    c.kindOverride = kind;
    c.override_ = {en, hans, hant};
    if (!tipEn.empty() || !tipHans.empty() || !tipHant.empty()) { c.hasTip = true; c.tip = {tipEn, tipHans, tipHant}; }
  }
  void runtimeError(int line, const string& en, const string& hans, const string& hant) {
    auto& c = ctx();
    c.hasError = true;
    c.errEn = en;
    c.errZhHans = hans;
    c.errZhHant = hant;
    sig = SError;
    serverStatus = "error";
    emitUpdate("server", "{\"status\":\"error\",\"line\":" + jint(line) + "}");
  }

  // ---------- value helpers ----------
  static string toStr(const Value& v) {
    switch (v.t) {
      case Value::Null: return "";
      case Value::Bool: return v.b ? "1" : "";
      case Value::Num: return dtoa(v.n);
      case Value::Str: return v.s;
      case Value::ArrT: return "Array";
      default: return "Object";
    }
  }
  static double toNum(const Value& v) {
    switch (v.t) {
      case Value::Null: return 0;
      case Value::Bool: return v.b ? 1 : 0;
      case Value::Num: return v.n;
      case Value::Str: { char* end = nullptr; double d = std::strtod(v.s.c_str(), &end); return d; }
      default: return 0;
    }
  }
  static bool isTruthy(const Value& v) {
    switch (v.t) {
      case Value::Null: return false;
      case Value::Bool: return v.b;
      case Value::Num: return v.n != 0;
      case Value::Str: return !(v.s.empty() || v.s == "0");
      case Value::ArrT: return v.arr && !v.arr->keys.empty();
      default: return true;
    }
  }
  static string keyOf(const Value& v) {
    if (v.t == Value::Str) return v.s;
    if (v.t == Value::Num) return dtoa(v.n);
    if (v.t == Value::Bool) return v.b ? "1" : "";
    return "";
  }
  static string formatValue(const Value& v) {
    switch (v.t) {
      case Value::Null: return "null";
      case Value::Bool: return v.b ? "true" : "false";
      case Value::Num: return dtoa(v.n);
      case Value::Str: return quoteDisplay(v.s);
      case Value::ArrT: return "Array";
      case Value::Conn: return "mysqli";
      case Value::Stmt: return "mysqli_stmt";
    }
    return "null";
  }
  static bool strictEq(const Value& a, const Value& b) {
    if (a.t != b.t) {
      if (a.t == Value::Conn || b.t == Value::Conn || a.t == Value::Stmt || b.t == Value::Stmt) return false;
      return false;
    }
    switch (a.t) {
      case Value::Null: return true;
      case Value::Bool: return a.b == b.b;
      case Value::Num: return a.n == b.n;
      case Value::Str: return a.s == b.s;
      default: return a.obj == b.obj;
    }
  }
  static bool looseEq(const Value& a, const Value& b) {
    if (a.t == b.t) return strictEq(a, b);
    if (a.t == Value::Null) return !isTruthy(b);
    if (b.t == Value::Null) return !isTruthy(a);
    if (a.t == Value::Bool || b.t == Value::Bool) return isTruthy(a) == isTruthy(b);
    if ((a.t == Value::Num && b.t == Value::Str) || (a.t == Value::Str && b.t == Value::Num)) {
      const string& s = a.t == Value::Str ? a.s : b.s;
      if (!isNumericStr(s)) return false;
      return toNum(a) == toNum(b);
    }
    if (a.t == Value::Str && b.t == Value::Str) return a.s == b.s;
    return false;
  }
  static int compareVals(const Value& a, const Value& b) {
    bool an = (a.t == Value::Num || a.t == Value::Bool || a.t == Value::Null || (a.t == Value::Str && isNumericStr(a.s)));
    bool bn = (b.t == Value::Num || b.t == Value::Bool || b.t == Value::Null || (b.t == Value::Str && isNumericStr(b.s)));
    if (an && bn) {
      double x = toNum(a), y = toNum(b);
      return x < y ? -1 : (x > y ? 1 : 0);
    }
    string x = toStr(a), y = toStr(b);
    return x < y ? -1 : (x > y ? 1 : 0);
  }

  // ---------- node JSON builders ----------
  string jsonQueryPairs(const vector<std::pair<string, string>>& v) {
    string r = "[";
    for (size_t i = 0; i < v.size(); ++i) {
      if (i) r += ",";
      r += "{\"key\":" + jq(v[i].first) + ",\"value\":" + jq(v[i].second) + "}";
    }
    return r + "]";
  }
  string jsonCookies(const vector<CookieItem>& cs) {
    string r = "[";
    for (size_t i = 0; i < cs.size(); ++i) {
      auto& c = cs[i];
      if (i) r += ",";
      r += "{\"name\":" + jq(c.name) + ",\"value\":" + jq(c.value) + ",\"ttl\":" + jq(c.ttl) + ",\"session\":" + jbool(c.session) + ",\"pending\":" + jbool(c.pending) + "}";
    }
    return r + "]";
  }
  string browserCore(bool withCookies, bool pendingOnlyPreview = false) {
    string url = "/index.php";
    if (!getIn.empty()) {
      url += "?";
      for (size_t i = 0; i < getIn.size(); ++i) {
        if (i) url += "&";
        url += urlEncode(getIn[i].first) + "=" + urlEncode(getIn[i].second);
      }
    }
    string ck = "[]";
    if (withCookies) ck = jsonCookies(cookies);
    else if (pendingOnlyPreview) ck = jsonCookies(cookies);
    return "{\"kind\":\"browser\",\"url\":" + jq(url) + ",\"method\":" + jq(postIn.empty() ? "GET" : "POST") + ",\"query\":" + jsonQueryPairs(getIn) + ",\"post\":" + jsonQueryPairs(postIn) + ",\"cookies\":" + ck + "}";
  }
  string jsonBrowserBase() { return browserCore(false); }
  string jsonServer(const string& status, int line) {
    return "{\"kind\":\"server\",\"status\":" + jq(status) + ",\"line\":" + (line < 0 ? "null" : jint(line)) + ",\"method\":" + jq(postIn.empty() ? "GET" : "POST") + ",\"headersSent\":" + jbool(headersSent) + "}";
  }
  string jsonServerIdle() {
    return "{\"kind\":\"server\",\"status\":\"idle\",\"line\":null,\"method\":" + jq(postIn.empty() ? "GET" : "POST") + ",\"headersSent\":false}";
  }
  string jsonGate() {
    string checks = "[";
    for (size_t i = 0; i < gateChecks.size(); ++i) {
      auto& c = gateChecks[i];
      if (i) checks += ",";
      checks += "{\"condition\":" + jq(c.condition) + ",\"status\":" + jq(c.status) + ",\"detail\":" + jq(c.detail) + ",\"line\":" + jint(c.line) + "}";
    }
    checks += "]";
    string status = gateChecks.empty() ? "idle" : gateChecks.back().status;
    return "{\"kind\":\"gate\",\"status\":" + jq(status) + ",\"checks\":" + checks + "}";
  }
  string stagesJson(bool preview) {
    string st = "[";
    for (size_t i = 0; i < filterStages.size(); ++i) {
      auto& s = filterStages[i];
      if (i) st += ",";
      bool pending = preview || !s.done;
      st += "{\"fn\":" + jq(s.fn) + ",\"raw\":" + (pending && s.raw.empty() ? "null" : jq(s.raw)) + ",\"out\":" + (pending && s.out.empty() && !s.done ? "null" : jq(s.out)) + ",\"removed\":" + (pending && !s.done ? "null" : jq(s.removed)) + ",\"arg\":" + jq(s.arg) + ",\"line\":" + jint(s.line) + ",\"pending\":" + jbool(pending) + "}";
    }
    st += "]";
    return st;
  }
  string jsonFilterRuntime() { return "{\"kind\":\"filter\",\"status\":\"applied\",\"stages\":" + stagesJson(false) + "}"; }
  string filterPartial() { return "{\"status\":\"applied\",\"stages\":" + stagesJson(false) + "}"; }
  string sessionSlotsJson() {
    string r = "[";
    for (size_t i = 0; i < sessionSlots.size(); ++i) {
      if (i) r += ",";
      r += "{\"key\":" + jq(sessionSlots[i].key) + ",\"value\":" + jq(sessionSlots[i].value) + "}";
    }
    return r + "]";
  }
  string sessionCore() {
    return "\"id\":" + jq(sessionStarted ? sessionId : "") + ",\"status\":" + jq(sessionStarted ? "active" : "idle") + ",\"slots\":" + sessionSlotsJson();
  }
  string jsonSession() { return "{\"kind\":\"session\"," + sessionCore() + "}"; }
  string sessionPartial() { return "{" + sessionCore() + "}"; }
  string sqlSlotsJson(const vector<SqlSlot>& ss) {
    string r = "[";
    for (size_t i = 0; i < ss.size(); ++i) {
      auto& s = ss[i];
      if (i) r += ",";
      r += "{\"type\":" + (s.filled ? jq(string(1, s.type)) : string("null")) + ",\"value\":" + (s.filled ? jq(s.value) : string("null")) + ",\"filled\":" + jbool(s.filled) + "}";
    }
    return r + "]";
  }
  string sqlCore() {
    return "\"sql\":" + jq(sqlText) + ",\"slots\":" + sqlSlotsJson(sqlSlots) + ",\"status\":" + jq(sqlStatus);
  }
  string jsonSql() { return "{\"kind\":\"sql\"," + sqlCore() + "}"; }
  string sqlPartial() { return "{" + sqlCore() + "}"; }
  string mysqlCore() {
    string rows = "[";
    for (size_t i = 0; i < dbRows.size(); ++i) {
      if (i) rows += ",";
      rows += "{";
      for (size_t c = 0; c < dbColumns.size(); ++c) {
        if (c) rows += ",";
        rows += jq(dbColumns[c]) + ":" + jq(c < dbRows[i].size() ? dbRows[i][c] : "");
      }
      rows += "}";
    }
    rows += "]";
    return "\"database\":" + jq(dbName) + ",\"table\":" + jq(dbTable) + ",\"columns\":" + jsonStrArray(dbColumns) + ",\"rows\":" + rows + ",\"status\":" + jq(dbStatus) + ",\"error\":" + (dbError.empty() ? string("null") : jq(dbError));
  }
  string jsonMysql() { return "{\"kind\":\"mysql\"," + mysqlCore() + "}"; }
  string mysqlPartial() { return "{" + mysqlCore() + "}"; }
  string responseCore() {
    return "\"status\":200,\"lines\":" + jsonStrArray(outputs) + ",\"halted\":" + jbool(responseHalted);
  }
  string responsePartial() { return "{" + responseCore() + "}"; }
  string jsonResponse() { return "{\"kind\":\"response\"," + responseCore() + "}"; }

  // ---------- setup ----------
  void init(const string& inputsJson) {
    JsonReader jr(inputsJson);
    JVal in = jr.parseVal();
    if (const JVal* g = in.find("get")) if (g->t == JVal::Arr) for (auto& it : g->arr) getIn.push_back({it.str("key"), it.str("value")});
    if (const JVal* p = in.find("post")) if (p->t == JVal::Arr) for (auto& it : p->arr) postIn.push_back({it.str("key"), it.str("value")});
    if (const JVal* f = in.find("flags")) {
      flagEmptyUser = f->flag("emptyUsername");
      flagWrongDb = f->flag("wrongDbPassword");
    }
    if (flagEmptyUser) {
      bool found = false;
      for (auto& kv : postIn) if (kv.first == "user") { kv.second = ""; found = true; }
      if (!found) postIn.push_back({"user", ""});
    }
    getA = std::make_shared<Arr>();
    for (auto& kv : getIn) getA->set(kv.first, vStr(kv.second));
    postA = std::make_shared<Arr>();
    for (auto& kv : postIn) postA->set(kv.first, vStr(kv.second));
    sessionA = std::make_shared<Arr>();
    cookieA = std::make_shared<Arr>();
    serverA = std::make_shared<Arr>();
    serverA->set("REQUEST_METHOD", vStr(postIn.empty() ? "GET" : "POST"));
    serverA->set("SCRIPT_NAME", vStr("index.php"));
    serverA->set("HTTP_HOST", vStr("localhost"));
    scopes.push_back({});
    for (int si : P.stmts[P.root].body) {
      if (P.stmts[si].kind == SK::Function && !P.stmts[si].name.empty()) funcs[lower(P.stmts[si].name)] = si;
    }
  }

  // ---------- variable access ----------
  Value getVar(const string& name) {
    if (name == "_GET") return vArrOf(getA);
    if (name == "_POST") return vArrOf(postA);
    if (name == "_SESSION") return vArrOf(sessionA);
    if (name == "_COOKIE") return vArrOf(cookieA);
    if (name == "_SERVER") return vArrOf(serverA);
    auto& sc = scopes.back();
    auto it = sc.find(name);
    if (it != sc.end()) return it->second;
    return vNull();
  }
  void setVar(const string& name, const Value& v) { scopes.back()[name] = v; }

  // forward declarations
  Value callUserFunction(int fstmt, vector<Value>& argv, int line);

  // ---------- node side-effect helpers ----------
  void ensureTable(const string& table, const vector<string>& cols) {
    if (!table.empty()) dbTable = table;
    if (!cols.empty()) {
      vector<string> cs;
      cs.push_back("id");
      for (auto& c : cols) {
        string t = trimCopy(c);
        while (!t.empty() && t.front() == '`') t.erase(t.begin());
        while (!t.empty() && t.back() == '`') t.pop_back();
        if (!t.empty() && t != "id") cs.push_back(t);
      }
      if (cs.size() > 1) dbColumns = cs;
    }
  }
  void insertRow(const string& table, const vector<string>& cols, const vector<string>& vals) {
    ensureTable(table, cols);
    vector<string> row;
    row.push_back(std::to_string(dbRows.size() + 1));
    for (size_t c = 1; c < dbColumns.size(); ++c) {
      int idx = -1;
      for (size_t i = 0; i < cols.size(); ++i) if (trimCopy(cols[i]) == dbColumns[c]) idx = (int)i;
      row.push_back(idx >= 0 && idx < (int)vals.size() ? vals[idx] : "");
    }
    dbRows.push_back(row);
  }

  void pushFilterStage(const string& fn, const string& raw, const string& out, int line) {
    FilterStage s;
    s.fn = fn;
    s.raw = raw;
    s.out = out;
    s.line = line;
    s.done = true;
    if (fn == "htmlspecialchars") {
      int changed = 0;
      for (char c : raw) if (c == '&' || c == '<' || c == '>' || c == '"' || c == '\'') changed++;
      s.removed = changed == 0 ? "no change" : std::to_string(changed) + (changed == 1 ? " char escaped" : " chars escaped");
    } else {
      int n = (int)raw.size() - (int)out.size();
      s.removed = n == 0 ? "no change" : std::to_string(n) + (n == 1 ? " space trimmed" : " spaces trimmed");
    }
    filterStages.push_back(s);
    if (!spawned["filter"]) emitSpawn("filter", jsonFilterRuntime());
    else emitUpdate("filter", filterPartial());
  }

  void addCookie(const string& name, const string& value, const string& ttl, bool sessionCookie) {
    CookieItem it;
    it.name = name;
    it.value = value;
    it.ttl = ttl;
    it.session = sessionCookie;
    bool replaced = false;
    for (auto& c : cookies) if (c.name == name) { c = it; replaced = true; }
    if (!replaced) cookies.push_back(it);
    emitUpdate("browser", "{\"cookies\":" + jsonCookies(cookies) + "}");
  }

  // ---------- operations ----------
  Value doConnect(const vector<int>& args, int line);
  Value doPrepare(int connIdx, const string& sql, int line);
  Value doBind(int stmtIdx, const vector<Value>& argv, int line);
  Value doExecute(int stmtIdx, int line);
  Value doQuery(int connIdx, const string& sql, int line);
  Value doCloseConn(int connIdx, int line);
  Value doCloseStmt(int stmtIdx, int line);
  Value doSessionStart(int line);
  Value doSetCookie(const vector<Value>& av, int line);
  void doDie(const string& msg, int line);
  void appendOutput(const string& text, bool halted, int line, bool toast);
  void pushBrowserCookiesOnly() { emitUpdate("browser", "{\"cookies\":" + jsonCookies(cookies) + "}"); }

  // ---------- expression evaluation ----------
  Value eval(int e) {
    if (e < 0 || sig != SNone) return vNull();
    Expr& x = P.exprs[e];
    switch (x.kind) {
      case EK::Lit:
        if (x.lit == 1) return vStr(x.text);
        if (x.lit == 2) return vNum(x.num);
        if (x.lit == 3) return vBool(x.bval);
        return vNull();
      case EK::Var: return getVar(x.text);
      case EK::Name:
        runtimeError(x.line,
          "I don't know the word `" + x.text + "`. In PHP variables start with $ — try `$" + x.text + "` — or call a function with parentheses.",
          "我不认识 `" + x.text + "`。PHP 变量要以 $ 开头（试试 `$" + x.text + "`），函数调用要带括号。",
          "我不認識 `" + x.text + "`。PHP 變數要以 $ 開頭（試試 `$" + x.text + "`），函式呼叫要帶括號。");
        return vNull();
      case EK::Interp: {
        string out;
        for (size_t i = 0; i < x.args.size(); ++i) {
          out += x.texts[i];
          Value v = eval(x.args[i]);
          if (sig != SNone) return vNull();
          out += toStr(v);
        }
        out += x.texts.back();
        return vStr(out);
      }
      case EK::Arr: {
        Value a = vArr();
        for (auto& it : x.items) {
          Value v = eval(it.val);
          if (sig != SNone) return vNull();
          string k;
          if (it.key >= 0) {
            Value kv = eval(it.key);
            if (sig != SNone) return vNull();
            k = keyOf(kv);
          } else k = std::to_string(a.arr->keys.size());
          a.arr->set(k, v);
        }
        return a;
      }
      case EK::Unary: {
        Value v = eval(x.a);
        if (sig != SNone) return vNull();
        if (x.text == "!") return vBool(!isTruthy(v));
        if (x.text == "-") return vNum(-toNum(v));
        return vNum(toNum(v));
      }
      case EK::Binary: return evalBinary(x);
      case EK::Assign: return evalAssign(x);
      case EK::Index: return evalIndex(x);
      case EK::Call: return evalCall(x);
      case EK::Method: return evalMethod(x);
      case EK::New: return evalNew(x);
      case EK::Prop: return evalProp(x);
      case EK::Ternary: {
        Value t = eval(x.a);
        if (sig != SNone) return vNull();
        if (isTruthy(t)) { if (x.b >= 0) return eval(x.b); return t; }
        return eval(x.c);
      }
    }
    return vNull();
  }

  Value evalBinary(Expr& x) {
    const string op = x.text;
    if (op == "&&" || op == "||") {
      Value l = eval(x.a);
      if (sig != SNone) return vNull();
      bool lt = isTruthy(l);
      if (op == "&&" && !lt) return vBool(false);
      if (op == "||" && lt) return vBool(true);
      Value r = eval(x.b);
      if (sig != SNone) return vNull();
      return vBool(isTruthy(r));
    }
    if (op == "??") {
      Value l = eval(x.a);
      if (sig != SNone) return vNull();
      return l.t == Value::Null ? eval(x.b) : l;
    }
    Value l = eval(x.a);
    if (sig != SNone) return vNull();
    Value r = eval(x.b);
    if (sig != SNone) return vNull();
    if (op == ".") return vStr(toStr(l) + toStr(r));
    if (op == "+" || op == "-" || op == "*" || op == "/" || op == "%") {
      double a = toNum(l), b = toNum(r);
      if (op == "+") return vNum(a + b);
      if (op == "-") return vNum(a - b);
      if (op == "*") return vNum(a * b);
      if (op == "/") return vNum(b == 0 ? 0 : a / b);
      return vNum((double)((long long)a % (b == 0 ? 1 : (long long)b)));
    }
    if (op == "==") return vBool(looseEq(l, r));
    if (op == "!=") return vBool(!looseEq(l, r));
    if (op == "===") return vBool(strictEq(l, r));
    if (op == "!==") return vBool(!strictEq(l, r));
    if (op == "<" || op == ">" || op == "<=" || op == ">=") {
      int c = compareVals(l, r);
      if (op == "<") return vBool(c < 0);
      if (op == ">") return vBool(c > 0);
      if (op == "<=") return vBool(c <= 0);
      return vBool(c >= 0);
    }
    return vNull();
  }

  Value evalIndex(Expr& x) {
    bool isGet = false, isPost = false;
    if (P.exprs[x.a].kind == EK::Var) {
      if (P.exprs[x.a].text == "_GET") isGet = true;
      else if (P.exprs[x.a].text == "_POST") isPost = true;
    }
    Value base = eval(x.a);
    if (sig != SNone) return vNull();
    Value idx = eval(x.b);
    if (sig != SNone) return vNull();
    string key = keyOf(idx);
    Value res = vNull();
    if (base.t == Value::ArrT && base.arr) res = base.arr->get(key);
    else if (base.t == Value::Str) {
      long i = (long)toNum(idx);
      if (i >= 0 && i < (long)base.s.size()) res = vStr(string(1, base.s[(size_t)i]));
    }
    if (isGet || isPost) {
      bool exists = (isGet ? getA : postA)->has(key);
      string label = string(isGet ? "GET " : "POST ") + key + (exists ? " = " + toStr(res) : " (missing)");
      emitPacket("http", Bi{label, label, label}, isGet ? "sky" : "violet", "forward");
    }
    return res;
  }

  Value evalProp(Expr& x) {
    Value obj = eval(x.a);
    if (sig != SNone) return vNull();
    if (obj.t == Value::Conn) {
      DbConn& c = conns[obj.obj];
      string p = lower(x.text);
      if (p == "connect_error") return c.connected ? vNull() : vStr(c.error);
      if (p == "connect_errno") return vNum(c.connected ? 0 : c.errno);
      return vNull();
    }
    runtimeError(x.line,
      "Property `->" + x.text + "` isn't simulated for this value. This sandbox only knows mysqli's `connect_error` and `connect_errno`.",
      "这个值没有 `->" + x.text + "` 属性。沙箱里只模拟了 mysqli 的 `connect_error` 和 `connect_errno`。",
      "這個值沒有 `->" + x.text + "` 屬性。沙箱裡只模擬了 mysqli 的 `connect_error` 和 `connect_errno`。");
    return vNull();
  }

  Value evalNew(Expr& x) {
    string cls = lower(x.text);
    if (cls != "mysqli") {
      runtimeError(x.line, "Only `new mysqli(...)` is simulated in this sandbox.", "沙箱里只模拟了 `new mysqli(...)` 这一种对象创建。", "沙箱裡只模擬了 `new mysqli(...)` 這一種物件建立方式。");
      return vNull();
    }
    return doConnect(x.args, x.line);
  }

  Value evalCall(Expr& x) {
    string fn = lower(x.text);
    int line = x.line;
    if (fn == "empty") {
      if (x.args.empty()) return vBool(true);
      Value v = eval(x.args[0]);
      if (sig != SNone) return vNull();
      return vBool(!isTruthy(v));
    }
    if (fn == "isset") {
      for (int a : x.args) {
        Value v = eval(a);
        if (sig != SNone) return vNull();
        if (v.t == Value::Null) return vBool(false);
      }
      return vBool(!x.args.empty());
    }
    if (fn == "die" || fn == "exit") {
      string msg;
      for (size_t i = 0; i < x.args.size(); ++i) {
        Value v = eval(x.args[i]);
        if (sig != SNone) return vNull();
        if (i) msg += " ";
        msg += toStr(v);
      }
      doDie(msg, line);
      return vNull();
    }
    if (fn == "trim" || fn == "ltrim" || fn == "rtrim") {
      if (x.args.empty()) return vStr("");
      Value v = eval(x.args[0]);
      if (sig != SNone) return vNull();
      string raw = toStr(v);
      string out = fn == "trim" ? trimBoth(raw) : (fn == "ltrim" ? trimLeft(raw) : trimRight(raw));
      pushFilterStage(fn, raw, out, line);
      return vStr(out);
    }
    if (fn == "htmlspecialchars") {
      if (x.args.empty()) return vStr("");
      Value v = eval(x.args[0]);
      if (sig != SNone) return vNull();
      string raw = toStr(v);
      string out = htmlEscape(raw);
      pushFilterStage("htmlspecialchars", raw, out, line);
      return vStr(out);
    }
    if (fn == "session_start") {
      return doSessionStart(line);
    }
    if (fn == "setcookie") {
      vector<Value> av;
      for (int a : x.args) {
        av.push_back(eval(a));
        if (sig != SNone) return vNull();
      }
      return doSetCookie(av, line);
    }
    if (fn == "time") return vNum(NOW_TS);
    if (fn == "strlen") {
      Value v = x.args.empty() ? vStr("") : eval(x.args[0]);
      if (sig != SNone) return vNull();
      return vNum((double)toStr(v).size());
    }
    if (fn == "strtolower" || fn == "strtoupper") {
      Value v = x.args.empty() ? vStr("") : eval(x.args[0]);
      if (sig != SNone) return vNull();
      string s = toStr(v);
      for (char& c : s) c = fn == "strtolower" ? (char)tolower((unsigned char)c) : (char)toupper((unsigned char)c);
      return vStr(s);
    }
    if (fn == "strip_tags") {
      Value v = x.args.empty() ? vStr("") : eval(x.args[0]);
      if (sig != SNone) return vNull();
      string s = toStr(v), o;
      bool inTag = false;
      for (char c : s) {
        if (c == '<') inTag = true;
        else if (c == '>' && inTag) inTag = false;
        else if (!inTag) o += c;
      }
      return vStr(o);
    }
    if (fn == "intval") {
      Value v = x.args.empty() ? vStr("") : eval(x.args[0]);
      if (sig != SNone) return vNull();
      return vNum((double)(long long)toNum(v));
    }
    if (fn == "is_numeric") {
      Value v = x.args.empty() ? vStr("") : eval(x.args[0]);
      if (sig != SNone) return vNull();
      return vBool(isNumericStr(toStr(v)));
    }
    auto it = funcs.find(fn);
    if (it != funcs.end()) {
      vector<Value> av;
      for (int a : x.args) {
        av.push_back(eval(a));
        if (sig != SNone) return vNull();
      }
      return callUserFunction(it->second, av, line);
    }
    runtimeError(line,
      "I don't simulate `" + x.text + "()` yet. Try trim(), htmlspecialchars(), session_start(), setcookie(), time(), empty(), isset(), strlen() — or the MySQLi methods.",
      "沙箱暂时还不支持 `" + x.text + "()`。可以试试 trim()、htmlspecialchars()、session_start()、setcookie()、time()、empty()、isset()、strlen()，或者 MySQLi 的方法。",
      "沙箱暫時還不支援 `" + x.text + "()`。可以試試 trim()、htmlspecialchars()、session_start()、setcookie()、time()、empty()、isset()、strlen()，或是 MySQLi 的方法。");
    return vNull();
  }

  Value evalMethod(Expr& x) {
    Value obj = eval(x.a);
    if (sig != SNone) return vNull();
    string m = lower(x.text);
    if (obj.t == Value::Conn) {
      int ci = obj.obj;
      if (m == "prepare") {
        if (x.args.empty()) {
          runtimeError(x.line, "prepare() needs the SQL string as its first argument.", "prepare() 的第一个参数是 SQL 字符串。", "prepare() 的第一個參數是 SQL 字串。");
          return vNull();
        }
        Value a = eval(x.args[0]);
        if (sig != SNone) return vNull();
        return doPrepare(ci, toStr(a), x.line);
      }
      if (m == "query") {
        if (x.args.empty()) {
          runtimeError(x.line, "query() needs the SQL string as its first argument.", "query() 的第一个参数是 SQL 字符串。", "query() 的第一個參數是 SQL 字串。");
          return vNull();
        }
        Value a = eval(x.args[0]);
        if (sig != SNone) return vNull();
        return doQuery(ci, toStr(a), x.line);
      }
      if (m == "close") return doCloseConn(ci, x.line);
      if (m == "real_escape_string") {
        Value a = x.args.empty() ? vStr("") : eval(x.args[0]);
        if (sig != SNone) return vNull();
        string s = toStr(a), o;
        for (char c : s) {
          if (c == '\'' || c == '"' || c == '\\') o += '\\';
          o += c;
        }
        return vStr(o);
      }
      runtimeError(x.line,
        "`$conn->" + x.text + "()` isn't part of this MySQLi sandbox. Supported: prepare(), query(), close().",
        "这个 MySQLi 沙箱里没有 `$conn->" + x.text + "()`。支持的方法有 prepare()、query()、close()。",
        "這個 MySQLi 沙箱裡沒有 `$conn->" + x.text + "()`。支援的方法有 prepare()、query()、close()。");
      return vNull();
    }
    if (obj.t == Value::Stmt) {
      int si = obj.obj;
      if (m == "bind_param") {
        vector<Value> av;
        for (int a : x.args) {
          av.push_back(eval(a));
          if (sig != SNone) return vNull();
        }
        return doBind(si, av, x.line);
      }
      if (m == "execute") return doExecute(si, x.line);
      if (m == "close") return doCloseStmt(si, x.line);
      runtimeError(x.line,
        "`$stmt->" + x.text + "()` isn't simulated. Supported: bind_param(), execute(), close().",
        "沙箱里只模拟了 `$stmt->bind_param()`、`execute()` 和 `close()`。",
        "沙箱裡只模擬了 `$stmt->bind_param()`、`execute()` 和 `close()`。");
      return vNull();
    }
    runtimeError(x.line,
      "I can't call `->" + x.text + "()` on this value — it isn't a MySQLi connection or statement. Did the earlier line run successfully?",
      "这个值不是 MySQLi 连接或语句对象，无法调用 `->" + x.text + "()`。检查一下前面的代码是否成功执行。",
      "這個值不是 MySQLi 連線或語句物件，無法呼叫 `->" + x.text + "()`。檢查一下前面的程式碼是否成功執行。");
    return vNull();
  }

  Value evalAssign(Expr& x) {
    int target = x.a;
    Expr& t = P.exprs[target];
    // $_SESSION['key'] = value
    if (t.kind == EK::Index && P.exprs[t.a].kind == EK::Var && P.exprs[t.a].text == "_SESSION") {
      Value keyV = eval(t.b);
      if (sig != SNone) return vNull();
      string key = keyOf(keyV);
      if (!sessionStarted) {
        runtimeError(x.line, "The session isn't started yet. Call `session_start()` before writing to `$_SESSION`.", "会话还没开启。写 `$_SESSION` 之前要先调用 `session_start()`。", "工作階段還沒開啟。寫 `$_SESSION` 之前要先呼叫 `session_start()`。");
        return vNull();
      }
      Value val = eval(x.b);
      if (sig != SNone) return vNull();
      Value prev = sessionA->get(key);
      if (x.text == ".=") val = vStr(toStr(prev) + toStr(val));
      else if (x.text == "+=") val = vNum(toNum(prev) + toNum(val));
      else if (x.text == "-=") val = vNum(toNum(prev) - toNum(val));
      else if (x.text == "*=") val = vNum(toNum(prev) * toNum(val));
      sessionA->set(key, val);
      bool found = false;
      for (auto& s : sessionSlots) if (s.key == key) { s.value = toStr(val); found = true; }
      if (!found) sessionSlots.push_back({key, toStr(val)});
      if (!spawned["session"]) emitSpawn("session", jsonSession());
      else emitUpdate("session", sessionPartial());
      writeVar("$_SESSION['" + key + "']", formatValue(val));
      string shown = truncChars(toStr(val), 24);
      setExplain("session",
        "Stores `" + key + " = " + shown + "` in the server-side Session Vault. The browser only holds the session ID; the real value never leaves the server.",
        "把 `" + key + " = " + shown + "` 存进服务器端的 Session 保险库。浏览器手里只有会话 ID，真正的数据始终留在服务器。",
        "把 `" + key + " = " + shown + "` 存進伺服器端的工作階段保險庫。瀏覽器手上只有工作階段 ID，真正的資料始終留在伺服器。",
        "Session data lives on the server — users can't see or edit it, unlike cookies.",
        "Session 数据保存在服务器上，用户看不到也改不了——这一点和 Cookie 很不一样。",
        "工作階段資料存放在伺服器上，使用者看不到也改不了——這一點和 Cookie 很不一樣。");
      return val;
    }
    if (t.kind == EK::Var) {
      string name = t.text;
      if (name == "_GET" || name == "_POST" || name == "_COOKIE" || name == "_SERVER" || name == "_SESSION") {
        runtimeError(x.line,
          "`$" + name + "` is owned by PHP / the browser — your script can only read it (except individual `$_SESSION['key']` slots).",
          "`$" + name + "` 归 PHP 或浏览器所有，脚本只能读它（`$_SESSION['key']` 可以单独赋值）。",
          "`$" + name + "` 歸 PHP 或瀏覽器所有，指令碼只能讀它（`$_SESSION['key']` 可以單獨賦值）。");
        return vNull();
      }
      Value val = eval(x.b);
      if (sig != SNone) return vNull();
      Value prev = getVar(name);
      if (x.text == ".=") val = vStr(toStr(prev) + toStr(val));
      else if (x.text == "+=") val = vNum(toNum(prev) + toNum(val));
      else if (x.text == "-=") val = vNum(toNum(prev) - toNum(val));
      else if (x.text == "*=") val = vNum(toNum(prev) * toNum(val));
      else if (x.text == "/=") { double d = toNum(val); val = vNum(d == 0 ? 0 : toNum(prev) / d); }
      setVar(name, val);
      writeVar("$" + name, formatValue(val));
      return val;
    }
    if (t.kind == EK::Index) {
      int cur = target;
      string rootName;
      while (P.exprs[cur].kind == EK::Index) cur = P.exprs[cur].a;
      if (P.exprs[cur].kind == EK::Var) rootName = P.exprs[cur].text;
      Value base = eval(t.a);
      if (sig != SNone) return vNull();
      Value keyV = eval(t.b);
      if (sig != SNone) return vNull();
      string key = keyOf(keyV);
      Value val = eval(x.b);
      if (sig != SNone) return vNull();
      if (base.t == Value::Null) {
        base = vArr();
        if (!rootName.empty()) setVar(rootName, base);
      }
      if (base.t != Value::ArrT) {
        runtimeError(x.line, "This value isn't an array, so I can't write to a key on it.", "这个值不是数组，不能用 ['key'] 往里面写东西。", "這個值不是陣列，不能用 ['key'] 往裡面寫東西。");
        return vNull();
      }
      Value prev = base.arr->get(key);
      if (x.text == ".=") val = vStr(toStr(prev) + toStr(val));
      else if (x.text == "+=") val = vNum(toNum(prev) + toNum(val));
      base.arr->set(key, val);
      if (!rootName.empty()) setVar(rootName, base);
      writeVar("$" + rootName + "['" + key + "']", formatValue(val));
      return val;
    }
    runtimeError(x.line, "I can't assign to this expression.", "这个表达式不能被赋值。", "這個運算式不能被賦值。");
    return vNull();
  }
};

// ---------- operations ----------
inline Value Engine::doConnect(const vector<int>& args, int line) {
  vector<Value> av;
  for (int e : args) {
    av.push_back(eval(e));
    if (sig != SNone) return vNull();
  }
  string host = av.size() > 0 ? toStr(av[0]) : "localhost";
  string user = av.size() > 1 ? toStr(av[1]) : "root";
  string pass = av.size() > 2 ? toStr(av[2]) : "";
  string db = av.size() > 3 ? toStr(av[3]) : "";
  (void)pass;
  DbConn c;
  c.host = host;
  c.user = user;
  c.db = db;
  if (flagWrongDb) {
    c.connected = false;
    c.errno = 1045;
    c.error = "Access denied for user '" + user + "'@'localhost' (using password: YES)";
  } else {
    c.connected = true;
  }
  conns.push_back(c);
  int id = (int)conns.size() - 1;
  dbName = db.empty() ? "demo_app" : db;
  dbStatus = c.connected ? "connected" : "failed";
  dbError = c.connected ? "" : c.error;
  if (!spawned["mysql"]) emitSpawn("mysql", jsonMysql());
  else emitUpdate("mysql", mysqlPartial());
  emitConnect("db-link", "server", "mysql", c.connected ? "Connected" : "Connection failed", c.connected ? "amber" : "rose", c.connected ? "ok" : "error", !c.connected, "out-right", "in");
  emitPacket("db-link", c.connected ? Bi{"handshake", "握手", "握手"} : Bi{"error 1045", "error 1045", "error 1045"}, c.connected ? "amber" : "rose", "forward");
  if (c.connected) {
    setExplain("connect",
      "`new mysqli(...)` opens a connection to MySQL at `" + host + "` as `" + user + "` (database `" + (db.empty() ? "(none)" : db) + "`). The pipeline from the PHP server to the database lights up.",
      "`new mysqli(...)` 以 `" + user + "` 的身份连接 `" + host + "` 上的 MySQL（数据库 `" + (db.empty() ? "（未指定）" : db) + "`）。PHP 服务器到数据库之间的管道亮起来了。",
      "`new mysqli(...)` 以 `" + user + "` 的身分連線到 `" + host + "` 上的 MySQL（資料庫 `" + (db.empty() ? "（未指定）" : db) + "`）。PHP 伺服器到資料庫之間的管線亮起來了。",
      "A real app keeps the host, user and password in configuration or environment variables — never inline in every page.",
      "真实项目里，主机、用户名、密码应放在配置文件或环境变量中，而不是写在每个页面里。",
      "真實專案裡，主機、使用者名稱、密碼應放在設定檔或環境變數中，而不是寫在每個頁面裡。");
  } else {
    setExplain("connect",
      "MySQL refused the connection: `" + c.error + "`. The object is still returned, and `$conn->connect_error` is now set — that's what the guard checks next.",
      "MySQL 拒绝了连接：`" + c.error + "`。连接对象仍然会返回，但 `$conn->connect_error` 已经有值——下一步的校验门就会检查它。",
      "MySQL 拒絕了連線：`" + c.error + "`。連線物件仍然會回傳，但 `$conn->connect_error` 已經有值——下一步的驗證閘門就會檢查它。",
      "Always check `$conn->connect_error` before running queries, and never show raw database errors to users.",
      "执行查询前一定先检查 `$conn->connect_error`，同时不要把原始数据库错误直接展示给用户。",
      "執行查詢前一定先檢查 `$conn->connect_error`，同時不要把原始資料庫錯誤直接顯示給使用者。");
    emitToast("error", Bi{"Connection failed", "连接失败", "連線失敗"}, Bi{c.error, c.error, c.error});
  }
  Value v;
  v.t = Value::Conn;
  v.obj = id;
  return v;
}

inline Value Engine::doPrepare(int connIdx, const string& sql, int line) {
  if (connIdx < 0 || connIdx >= (int)conns.size()) {
    runtimeError(line, "I can't find the MySQL connection to prepare on.", "找不到可以用来 prepare 的 MySQL 连接对象。", "找不到可以用來 prepare 的 MySQL 連線物件。");
    return vNull();
  }
  DbConn& c = conns[connIdx];
  if (!c.connected || c.closed) {
    runtimeError(line,
      "The MySQL connection isn't open, so `prepare()` can't run. Check `$conn->connect_error` and make sure the connection succeeded first.",
      "MySQL 连接没有建立，`prepare()` 无法执行。先检查 `$conn->connect_error`，确认连接成功后再 prepare。",
      "MySQL 連線沒有建立，`prepare()` 無法執行。先檢查 `$conn->connect_error`，確認連線成功後再 prepare。");
    return vNull();
  }
  PreparedStmt st;
  st.conn = connIdx;
  st.sql = sql;
  int n = countPlaceholders(sql);
  for (int i = 0; i < n; ++i) { SqlSlot s; s.filled = false; st.slots.push_back(s); }
  ParsedInsert pi = parseInsertSql(sql);
  if (pi.ok) {
    st.table = pi.table;
    st.columns = pi.columns;
    ensureTable(pi.table, pi.columns);
    if (spawned["mysql"]) emitUpdate("mysql", mysqlPartial());
  }
  stmts.push_back(st);
  int sid = (int)stmts.size() - 1;
  sqlSpawned = true;
  sqlText = sql;
  sqlSlots = stmts[sid].slots;
  sqlStatus = "prepared";
  if (!spawned["sql"]) emitSpawn("sql", jsonSql());
  else emitUpdate("sql", sqlPartial());
  emitConnect("prepare-link", "server", "sql", "prepare()", "rose", "active", true, "out-bottom", "in");
  emitConnect("exec-link", "sql", "mysql", "execute()", "rose", "idle", true, "out", "in");
  emitPacket("prepare-link", Bi{"SQL template", "SQL 模板", "SQL 範本"}, "rose", "forward");
  setExplain("prepare",
    "`prepare()` sends the SQL template to MySQL to be compiled first. Each `?` is a placeholder — the query's structure is fixed before any user data is involved, which is what defuses SQL injection.",
    "`prepare()` 先把 SQL 模板交给 MySQL 编译。每个 `?` 都是占位符——在用户数据出现之前，查询结构就已经固定，这正是防住 SQL 注入的关键。",
    "`prepare()` 先把 SQL 範本交給 MySQL 編譯，這就是「預處理」的第一步。每個 `?` 都是佔位符——在使用者資料出現之前，查詢結構就已經固定，這正是擋住 SQL 注入的關鍵。",
    "Prepared statements keep SQL and data on separate tracks. Try typing  ' OR 1=1 --  as the username and watch it stay harmless data.",
    "预处理语句让 SQL 和用户数据各走各的路。试试把用户名改成  ' OR 1=1 --  ，看它只能乖乖当普通文本。",
    "預處理語句讓 SQL 和使用者資料各走各的路。試試把使用者名稱改成  ' OR 1=1 --  ，看它只能乖乖當成一般文字。");
  Value v;
  v.t = Value::Stmt;
  v.obj = sid;
  return v;
}

inline Value Engine::doBind(int stmtIdx, const vector<Value>& argv, int line) {
  if (stmtIdx < 0 || stmtIdx >= (int)stmts.size()) {
    runtimeError(line, "I can't find the prepared statement to bind values to.", "找不到要绑定参数的预处理语句对象。", "找不到要綁定參數的預處理語句物件。");
    return vNull();
  }
  PreparedStmt& st = stmts[stmtIdx];
  if (st.slots.empty()) {
    runtimeError(line, "This prepared statement has no `?` placeholders, so there is nothing to bind.", "这条预处理语句没有 `?` 占位符，不需要 bind_param()。", "這條預處理語句沒有 `?` 佔位符，不需要 bind_param()。");
    return vNull();
  }
  if (argv.empty()) {
    runtimeError(line, "bind_param() needs a type string first, for example `bind_param('ss', $user, $email)`.", "bind_param() 的第一个参数是类型字符串，例如 `bind_param('ss', $user, $email)`。", "bind_param() 的第一個參數是類型字串，例如 `bind_param('ss', $user, $email)`。");
    return vNull();
  }
  string types = toStr(argv[0]);
  int argc = (int)argv.size() - 1;
  if (argc != (int)st.slots.size()) {
    runtimeError(line,
      "bind_param() got " + std::to_string(argc) + " value(s) but the SQL has " + std::to_string(st.slots.size()) + " ? placeholder(s). Match them one-to-one.",
      "bind_param() 传了 " + std::to_string(argc) + " 个值，但 SQL 里有 " + std::to_string(st.slots.size()) + " 个 ? 占位符，需要一一对应。",
      "bind_param() 傳了 " + std::to_string(argc) + " 個值，但 SQL 裡有 " + std::to_string(st.slots.size()) + " 個 ? 佔位符，需要一一對應。");
    return vNull();
  }
  if ((int)types.size() != (int)st.slots.size()) {
    runtimeError(line, "The type string in bind_param() should have one letter per ? slot — for example 'ss' for two strings.", "bind_param() 的类型字符串要和 ? 的数量一致，比如两个字符串用 'ss'。", "bind_param() 的類型字串要和 ? 的數量一致，例如兩個字串用 'ss'。");
    return vNull();
  }
  for (size_t i = 0; i < st.slots.size(); ++i) {
    st.slots[i].type = types[i];
    st.slots[i].value = toStr(argv[i + 1]);
    st.slots[i].filled = true;
  }
  sqlSlots = st.slots;
  sqlStatus = "bound";
  emitUpdate("sql", sqlPartial());
  string pairsEn, pairsZh;
  for (size_t i = 0; i < st.slots.size(); ++i) {
    if (i) { pairsEn += ", "; pairsZh += "、"; }
    pairsEn += "`" + quoteDisplay(st.slots[i].value).substr(0, 24) + "` (" + string(1, st.slots[i].type) + ")";
    pairsZh += "`" + quoteDisplay(st.slots[i].value).substr(0, 24) + "`（" + string(1, st.slots[i].type) + "）";
  }
  setExplain("bind",
    "`bind_param('" + types + "', ...)` snaps " + pairsEn + " into the `?` slots. The values travel to MySQL separately from the SQL text, so quotes or dashes inside them can never change the query.",
    "`bind_param('" + types + "', ...)` 把 " + pairsZh + " 按类型卡进 `?` 槽位。它们和 SQL 文本分开送到 MySQL，所以值里就算有引号、横线，也改不了查询结构。",
    "`bind_param('" + types + "', ...)` 把 " + pairsZh + " 按類型卡進 `?` 位置。它們和 SQL 文字分開送到 MySQL，所以值裡就算有引號、橫線，也改不了查詢結構。",
    "The first argument is a type map: s = string, i = integer, d = decimal, b = blob.",
    "第一个参数是类型表：s 表示字符串，i 表示整数，d 表示小数，b 表示二进制。",
    "第一個參數是類型表：s 代表字串，i 代表整數，d 代表小數，b 代表二進位。");
  return vBool(true);
}

inline Value Engine::doExecute(int stmtIdx, int line) {
  if (stmtIdx < 0 || stmtIdx >= (int)stmts.size()) {
    runtimeError(line, "I can't find the prepared statement to execute.", "找不到要执行的预处理语句对象。", "找不到要執行的預處理語句物件。");
    return vNull();
  }
  PreparedStmt& st = stmts[stmtIdx];
  if (st.closed) {
    runtimeError(line, "This statement was already closed — call `prepare()` again before `execute()`.", "这条语句已经关闭了——要再执行需要重新 `prepare()`。", "這條語句已經關閉了——要再執行需要重新 `prepare()`。");
    return vNull();
  }
  for (size_t i = 0; i < st.slots.size(); ++i) {
    if (!st.slots[i].filled) {
      runtimeError(line, "This statement still has empty `?` slots. Call `bind_param()` before `execute()`.", "这条语句的 `?` 槽位还没填满。先调用 `bind_param()`，再 `execute()`。", "這條語句的 `?` 位置還沒填滿。先呼叫 `bind_param()`，再 `execute()`。");
      return vNull();
    }
  }
  ParsedInsert pi = parseInsertSql(st.sql);
  vector<string> vals;
  for (auto& s : st.slots) vals.push_back(s.value);
  vector<string> cols = pi.ok ? pi.columns : st.columns;
  string table = pi.ok ? pi.table : st.table;
  insertRow(table, cols, vals);
  st.executed = true;
  sqlStatus = "executed";
  emitUpdate("sql", sqlPartial());
  emitUpdate("mysql", mysqlPartial());
  emitConnect("exec-link", "sql", "mysql", "execute()", "rose", "ok", false, "out", "in");
  emitPacket("exec-link", Bi{"INSERT · 1 row", "INSERT · 1 行", "INSERT · 1 筆"}, "rose", "forward");
  string tname = table.empty() ? string("users") : table;
  emitToast("ok", Bi{"1 row inserted", "已插入 1 行", "已新增 1 筆資料"}, Bi{tname + " has a new row", tname + " 表多了一行", tname + " 資料表多了一筆資料"});
  setExplain("execute",
    "`execute()` runs the prepared statement with the bound values. MySQL inserts one new row into `" + tname + "` — watch it slide into the table.",
    "`execute()` 带着绑定好的值执行预处理语句。MySQL 往 `" + tname + "` 表插入一条新记录——看它滑进右侧的表格里。",
    "`execute()` 帶著綁定好的值執行預處理語句。MySQL 往 `" + tname + "` 資料表插入一筆新資料——看它滑進右側的表格裡。",
    "One execute() inserts one row. The SQL structure never changes, no matter what the data says.",
    "每执行一次 execute() 插入一行。不管数据内容是什么，SQL 结构都不会改变。",
    "每執行一次 execute() 就插入一筆資料。不管資料內容是什麼，SQL 結構都不會改變。");
  return vBool(true);
}

inline Value Engine::doQuery(int connIdx, const string& sql, int line) {
  if (connIdx < 0 || connIdx >= (int)conns.size()) {
    runtimeError(line, "I can't find the MySQL connection to query on.", "找不到可以用来 query 的 MySQL 连接对象。", "找不到可以用來 query 的 MySQL 連線物件。");
    return vNull();
  }
  DbConn& c = conns[connIdx];
  if (!c.connected || c.closed) {
    runtimeError(line, "The MySQL connection isn't open, so `query()` can't run. Check `$conn->connect_error` first.", "MySQL 连接没有建立，`query()` 无法执行。先检查 `$conn->connect_error`。", "MySQL 連線沒有建立，`query()` 無法執行。先檢查 `$conn->connect_error`。");
    return vNull();
  }
  ParsedInsert pi = parseInsertSql(sql);
  if (!pi.ok) {
    runtimeError(line,
      "This sandbox only runs INSERT INTO ... (columns) VALUES (...) queries through query(). Try the prepared-statement preset for the safer pattern.",
      "沙箱里的 query() 只模拟 INSERT INTO ... (列名) VALUES (...) 这种插入语句。想学更安全的方式，可以看预处理语句的预设示例。",
      "沙箱裡的 query() 只模擬 INSERT INTO ... (欄位) VALUES (...) 這種插入語句。想學更安全的方式，可以看預處理語句的預設範例。");
    return vNull();
  }
  insertRow(pi.table, pi.columns, pi.values);
  emitUpdate("mysql", mysqlPartial());
  emitPacket("db-link", Bi{"INSERT · 1 row", "INSERT · 1 行", "INSERT · 1 筆"}, "amber", "forward");
  emitToast("ok", Bi{"1 row inserted", "已插入 1 行", "已新增 1 筆資料"}, Bi{pi.table + " has a new row", pi.table + " 表多了一行", pi.table + " 資料表多了一筆資料"});
  setExplain("query",
    "`query()` sends this SQL string straight to MySQL. One row is inserted into `" + pi.table + "`.",
    "`query()` 把这条 SQL 字符串直接交给 MySQL 执行，`" + pi.table + "` 表里多了一行。",
    "`query()` 把這條 SQL 字串直接交給 MySQL 執行，`" + pi.table + "` 資料表裡多了一筆資料。",
    "Building SQL by pasting user input into the string is the classic injection hole — compare with the prepared version in preset 4.",
    "把用户输入直接拼进 SQL 字符串是经典的注入漏洞——对比一下第 4 个预设里的预处理写法。",
    "把使用者輸入直接拼進 SQL 字串是經典的注入漏洞——對比一下第 4 個預設範例裡的預處理寫法。");
  return vBool(true);
}

inline Value Engine::doCloseConn(int connIdx, int line) {
  if (connIdx < 0 || connIdx >= (int)conns.size()) return vBool(true);
  conns[connIdx].closed = true;
  dbStatus = "closed";
  if (spawned["mysql"]) emitUpdate("mysql", "{\"status\":\"closed\"}");
  emitConnect("db-link", "server", "mysql", "Closed", "slate", "idle", true, "out-right", "in");
  setExplain("close",
    "Closes the MySQL connection. The pipeline goes idle — free the connection as soon as you're done with it.",
    "关闭 MySQL 连接，管道随之空闲。用完数据库后及时释放连接是个好习惯。",
    "關閉 MySQL 連線，管線隨之閒置。用完資料庫後及時釋放連線是個好習慣。");
  return vBool(true);
}

inline Value Engine::doCloseStmt(int stmtIdx, int line) {
  if (stmtIdx < 0 || stmtIdx >= (int)stmts.size()) return vBool(true);
  stmts[stmtIdx].closed = true;
  sqlStatus = "closed";
  if (spawned["sql"]) emitUpdate("sql", sqlPartial());
  setExplain("close",
    "Closes the prepared statement on the MySQL server. The blueprint is done — `$stmt` can't be executed again.",
    "关闭 MySQL 服务器上的预处理语句。这张 SQL 蓝图已经收工，`$stmt` 不能再执行了。",
    "關閉 MySQL 伺服器上的預處理語句。這張 SQL 藍圖已經收工，`$stmt` 不能再執行了。");
  return vBool(true);
}

inline Value Engine::doSessionStart(int line) {
  if (sessionStarted) {
    setExplain("session", "The session is already active — `session_start()` just resumes it.", "会话已经开启过了，`session_start()` 这次只是继续使用它。", "工作階段已經開啟過了，`session_start()` 這次只是繼續使用它。");
    return vBool(true);
  }
  sessionStarted = true;
  sessionId = "7f3a9c2e1b4d5e6f";
  if (!spawned["session"]) emitSpawn("session", jsonSession());
  else emitUpdate("session", sessionPartial());
  addCookie("PHPSESSID", sessionId, "session", true);
  emitPacket("http", Bi{"Set-Cookie PHPSESSID", "Set-Cookie PHPSESSID", "Set-Cookie PHPSESSID"}, "emerald", "back");
  if (headersSent) emitToast("info", Bi{"Headers already sent", "响应头已发送", "標頭已傳送"}, Bi{"session_start() ran after output — in real PHP the session cookie would be refused.", "session_start() 在输出之后才运行——真实 PHP 会拒绝发送会话 Cookie。", "session_start() 在輸出之後才執行——真實 PHP 會拒絕傳送工作階段 Cookie。"});
  setExplain("session",
    "`session_start()` opens (or resumes) a server-side session. PHP generates a session ID, keeps it in the Session Vault and sends it to the browser as the `PHPSESSID` cookie, so the next request can find the same session.",
    "`session_start()` 在服务器上开启（或恢复）一次会话。PHP 生成会话 ID 存进 Session 保险库，并通过 `PHPSESSID` cookie 交给浏览器，下次请求就能凭它找回同一份会话。",
    "`session_start()` 在伺服器上開啟（或恢復）一次工作階段。PHP 產生工作階段 ID 存進 Session 保險庫，並透過 `PHPSESSID` cookie 交給瀏覽器，下次請求就能憑它找回同一份工作階段。",
    "Call session_start() before any output (before echo or HTML) — headers must be sent first.",
    "session_start() 要放在任何输出（echo 或 HTML）之前——响应头必须先发出去。",
    "session_start() 要放在任何輸出（echo 或 HTML）之前——回應標頭必須先送出去。");
  return vBool(true);
}

static string humanTtlLocal(double secs, int lang) {
  long s = (long)secs;
  if (s <= 0) return lang == 0 ? "expired" : (lang == 1 ? "已过期" : "已過期");
  if (s % 86400 == 0) { long n = s / 86400; if (lang == 0) return std::to_string(n) + (n == 1 ? " day" : " days"); return std::to_string(n) + " 天"; }
  if (s % 3600 == 0) { long n = s / 3600; if (lang == 0) return std::to_string(n) + (n == 1 ? " hour" : " hours"); return std::to_string(n) + (lang == 1 ? " 小时" : " 小時"); }
  if (s % 60 == 0) { long n = s / 60; if (lang == 0) return std::to_string(n) + (n == 1 ? " minute" : " minutes"); return std::to_string(n) + (lang == 1 ? " 分钟" : " 分鐘"); }
  if (lang == 0) return std::to_string(s) + (s == 1 ? " second" : " seconds");
  return std::to_string(s) + " 秒";
}

inline Value Engine::doSetCookie(const vector<Value>& av, int line) {
  if (av.empty()) {
    runtimeError(line, "setcookie() needs at least a cookie name.", "setcookie() 至少要传入 cookie 的名字。", "setcookie() 至少要傳入 cookie 的名稱。");
    return vNull();
  }
  string name = toStr(av[0]);
  string value = av.size() > 1 ? toStr(av[1]) : "";
  string ttl = "session";
  string ttlHans = "会话期间";
  string ttlHant = "工作階段期間";
  bool sessionCookie = true;
  if (av.size() > 2 && av[2].t != Value::Null) {
    double exp = toNum(av[2]);
    double rel = 0;
    if (exp > 0 && exp < NOW_TS - 1000) rel = exp;      // a small number = relative TTL in seconds
    else if (exp > NOW_TS) rel = exp - NOW_TS;
    if (rel > 0) {
      ttl = humanTtl(rel);
      ttlHans = humanTtlLocal(rel, 1);
      ttlHant = humanTtlLocal(rel, 2);
      sessionCookie = false;
    } else if (exp > 0) {
      ttl = "expired";
      ttlHans = "已过期";
      ttlHant = "已過期";
      sessionCookie = false;
    }
  }
  addCookie(name, value, ttl, sessionCookie);
  emitPacket("http", Bi{"Set-Cookie " + name + "=" + value + " · " + ttl, "Set-Cookie " + name + "=" + value + " · " + ttlHans, "Set-Cookie " + name + "=" + value + " · " + ttlHant}, "amber", "back");
  if (headersSent) emitToast("info", Bi{"Headers already sent", "响应头已发送", "標頭已傳送"}, Bi{"setcookie() ran after output — in real PHP the cookie would be ignored.", "setcookie() 在输出之后才运行——真实 PHP 会忽略这个 Cookie。", "setcookie() 在輸出之後才執行——真實 PHP 會忽略這個 Cookie。"});
  setExplain("cookie",
    "`setcookie()` sends `Set-Cookie: " + name + "=" + value + "` with a lifetime of " + ttl + ". The browser files it in its cookie jar and sends it back on the next request.",
    "`setcookie()` 发出 `Set-Cookie: " + name + "=" + value + "`，有效期 " + ttlHans + "。浏览器把它收进 Cookie 罐，并在下一次请求时自动带上。",
    "`setcookie()` 送出 `Set-Cookie: " + name + "=" + value + "`，有效期 " + ttlHant + "。瀏覽器把它收進 Cookie 罐，並在下一次請求時自動帶上。",
    "Cookies live in users' browsers and can be read or edited — store a random token, never secrets.",
    "Cookie 存在用户浏览器里，可以被查看和修改——里面应该放随机的令牌，而不是机密信息。",
    "Cookie 存在使用者的瀏覽器裡，可以被查看和修改——裡面應該放隨機的權杖，而不是機密資訊。");
  return vBool(true);
}

inline void Engine::doDie(const string& msg, int line) {
  responseHalted = true;
  outputs.push_back(msg);
  if (!spawned["response"]) {
    emitSpawn("response", jsonResponse());
    emitConnect("response-link", "server", "response", "200 OK", "lime", "ok", false, "out-right", "in");
  } else emitUpdate("response", responsePartial());
  if (msg.empty()) emitPacket("response-link", Bi{"response", "响应", "回應"}, "rose", "forward");
  else { string dm = truncChars(msg, 28); emitPacket("response-link", Bi{dm, dm, dm}, "rose", "forward"); }
  if (msg.empty()) emitToast("error", Bi{"Script stopped", "脚本已停止", "指令碼已停止"}, Bi{"die() was called", "die() 被调用了", "die() 被呼叫了"});
  else { string dt = truncChars(msg, 90); emitToast("error", Bi{"Script stopped", "脚本已停止", "指令碼已停止"}, Bi{dt, dt, dt}); }
  serverStatus = "halted";
  emitUpdate("server", "{\"status\":\"halted\",\"line\":" + jint(line) + "}");
  setExplain("die",
    "`die()` stops the script immediately and sends its message to the browser as the response. Nothing after this line runs.",
    "`die()` 立刻终止脚本，并把这句话作为响应发回浏览器。这一行之后的代码一行都不会执行。",
    "`die()` 立刻終止指令碼，並把這句話當作回應傳回瀏覽器。這一行之後的程式碼一行都不會執行。",
    "die() is a blunt tool — handy for quick validation, but real apps usually render a friendly error page.",
    "die() 很直接——做快速校验很方便，不过真实项目里通常会给用户展示一个友好的错误页面。",
    "die() 很直接——做快速驗證很方便，不過真實專案裡通常會給使用者一個友善的錯誤頁面。");
  sig = SDie;
  dieMessage = msg;
}

inline void Engine::appendOutput(const string& text, bool halted, int line, bool toast) {
  (void)line;
  outputs.push_back(text);
  responseHalted = responseHalted || halted;
  bool first = !spawned["response"];
  if (first) {
    emitSpawn("response", jsonResponse());
    emitConnect("response-link", "server", "response", "200 OK", "lime", "ok", false, "out-right", "in");
  } else emitUpdate("response", responsePartial());
  if (text.empty()) emitPacket("response-link", Bi{"response", "响应", "回應"}, "lime", "forward");
  else { string tm = truncChars(text, 28); emitPacket("response-link", Bi{tm, tm, tm}, "lime", "forward"); }
  if (first && toast) {
    string nb = std::to_string(text.size());
    emitToast("ok", Bi{"200 OK", "200 OK", "200 OK"}, Bi{"text/html · " + nb + " bytes", "text/html · " + nb + " 字节", "text/html · " + nb + " 位元組"});
  }
  headersSent = true;
}

} // namespace pfs

namespace pfs {

// ---------- statement scanning helpers ----------
static bool exprContainsDie(Parser& P, int e) {
  if (e < 0) return false;
  Expr& x = P.exprs[e];
  if (x.kind == EK::Call) {
    string fn = lower(x.text);
    if (fn == "die" || fn == "exit") return true;
  }
  if (exprContainsDie(P, x.a) || exprContainsDie(P, x.b) || exprContainsDie(P, x.c)) return true;
  for (int a : x.args) if (exprContainsDie(P, a)) return true;
  for (auto& it : x.items) if (exprContainsDie(P, it.key) || exprContainsDie(P, it.val)) return true;
  return false;
}

static bool stmtContainsDie(Parser& P, int si) {
  if (si < 0) return false;
  Stmt& s = P.stmts[si];
  if (s.kind == SK::Function) return false;
  if (s.kind == SK::Expr) return exprContainsDie(P, s.a);
  if (s.kind == SK::Echo) { for (int a : s.args) if (exprContainsDie(P, a)) return true; return false; }
  if (s.kind == SK::If) {
    if (exprContainsDie(P, s.a)) return true;
    return stmtContainsDie(P, s.b) || stmtContainsDie(P, s.c);
  }
  if (s.kind == SK::While) { if (exprContainsDie(P, s.a)) return true; return stmtContainsDie(P, s.b); }
  if (s.kind == SK::Block) { for (int b : s.body) if (stmtContainsDie(P, b)) return true; return false; }
  if (s.kind == SK::Return) return exprContainsDie(P, s.a);
  return false;
}

// ---------- step helpers ----------
static void beginStep(Engine& E, int line) {
  StepCtx c;
  c.line = line;
  E.stack.push_back(std::move(c));
  E.lastLine = line;
}

static string writesJson(const vector<std::pair<string, string>>& ws) {
  string r = "[";
  for (size_t i = 0; i < ws.size(); ++i) {
    if (i) r += ",";
    r += "{\"name\":" + jq(ws[i].first) + ",\"value\":" + jq(ws[i].second) + "}";
  }
  return r + "]";
}

static void pushStepJson(Engine& E, const StepCtx& c, const string& kind, const Bi& ex, bool hasTip, const Bi& tip) {
  vector<string> nodes = c.nodes;
  if (std::find(nodes.begin(), nodes.end(), "server") == nodes.end()) nodes.push_back("server");
  string j = "{\"line\":" + jint(c.line) + ",\"kind\":" + jq(kind) + ",\"nodes\":" + jsonStrArray(nodes) + ",\"actions\":[";
  for (size_t i = 0; i < c.actions.size(); ++i) { if (i) j += ","; j += c.actions[i]; }
  j += "],\"explain\":" + biJson(ex) + ",\"tip\":";
  if (hasTip) j += biJson(tip);
  else j += "null";
  j += ",\"writes\":" + writesJson(c.writes) + "}";
  E.steps.push_back(j);
  auto& ln = E.lineNodes[c.line];
  for (auto& n : nodes) if (std::find(ln.begin(), ln.end(), n) == ln.end()) ln.push_back(n);
}

static void finalizeStep(Engine& E, const string& kind, const Bi& ex, bool hasTip, const Bi& tip) {
  StepCtx c = std::move(E.stack.back());
  E.stack.pop_back();
  pushStepJson(E, c, kind, ex, hasTip, tip);
}

static void finalizeError(Engine& E) {
  StepCtx c = std::move(E.stack.back());
  E.stack.pop_back();
  Bi ex;
  ex.en = c.errEn;
  ex.zhHans = c.errZhHans;
  ex.zhHant = c.errZhHant;
  pushStepJson(E, c, "error", ex, false, Bi());
}

static void finalizeOverride(Engine& E) {
  StepCtx c = std::move(E.stack.back());
  E.stack.pop_back();
  pushStepJson(E, c, c.kindOverride, c.override_, c.hasTip, c.tip);
}

static void discardStep(Engine& E) { E.stack.pop_back(); }

static void finalizeOnSignal(Engine& E) {
  StepCtx& c = E.stack.back();
  if (c.hasError) finalizeError(E);
  else if (c.hasOverride) finalizeOverride(E);
  else discardStep(E);
}

// ---------- explain helpers ----------
static Bi buildFilterExplain(Engine& E, int before, const string& target) {
  string en = target.empty() ? "Cleans the value before using it: " : "Cleans the value before storing it in `" + target + "`: ";
  string hans = target.empty() ? "先把值清洗一遍：" : "先清洗再存进 `" + target + "`：";
  string hant = target.empty() ? "先把值清理一遍：" : "先清理再存進 `" + target + "`：";
  int n = (int)E.filterStages.size() - before;
  for (int i = 0; i < n; ++i) {
    auto& st = E.filterStages[before + i];
    bool last = (i == n - 1);
    if (st.fn == "htmlspecialchars") {
      bool changed = st.removed.rfind("no change", 0) != 0;
      if (changed) {
        int chars = 0;
        for (char c : st.removed) { if (c >= '0' && c <= '9') chars = chars * 10 + (c - '0'); else break; }
        en += "`htmlspecialchars()` escapes " + std::to_string(chars) + " HTML character" + (chars == 1 ? "" : "s");
        hans += "`htmlspecialchars()` 转义了 " + std::to_string(chars) + " 个 HTML 字符";
        hant += "`htmlspecialchars()` 跳脫了 " + std::to_string(chars) + " 個 HTML 字元";
      } else {
        en += "`htmlspecialchars()` finds no HTML characters to escape";
        hans += "`htmlspecialchars()` 没有发现需要转义的 HTML 字符";
        hant += "`htmlspecialchars()` 沒有發現需要跳脫的 HTML 字元";
      }
    } else {
      if (st.removed.rfind("no change", 0) != 0) {
        int spaces = 0;
        for (char c : st.removed) { if (c >= '0' && c <= '9') spaces = spaces * 10 + (c - '0'); else break; }
        en += "`" + st.fn + "()` removes " + std::to_string(spaces) + " space" + (spaces == 1 ? "" : "s");
        hans += "`" + st.fn + "()` 去掉了 " + std::to_string(spaces) + " 个空格";
        hant += "`" + st.fn + "()` 去掉了 " + std::to_string(spaces) + " 個空格";
      } else {
        en += "`" + st.fn + "()` finds no extra spaces";
        hans += "`" + st.fn + "()` 没有多余的空格要去掉";
        hant += "`" + st.fn + "()` 沒有多餘的空格要去掉";
      }
    }
    if (!last) { en += ", then "; hans += "，"; hant += "，"; }
  }
  if (n > 0) {
    string rawShown = quoteDisplay(truncChars(E.filterStages[before].raw, 24));
    string outShown = quoteDisplay(truncChars(E.filterStages[before + n - 1].out, 24));
    en += ". Result: " + rawShown + " → " + outShown + ".";
    hans += "。结果：" + rawShown + " → " + outShown + "。";
    hant += "。結果：" + rawShown + " → " + outShown + "。";
  }
  Bi b;
  b.en = en;
  b.zhHans = hans;
  b.zhHant = hant;
  return b;
}

static bool matchSuperRead(Parser& P, int rhs, string& super, string& key) {
  int target = rhs;
  if (P.exprs[target].kind == EK::Binary && P.exprs[target].text == "??") target = P.exprs[target].a;
  if (P.exprs[target].kind != EK::Index) return false;
  int base = P.exprs[target].a;
  if (P.exprs[base].kind != EK::Var) return false;
  string name = P.exprs[base].text;
  if (name != "_GET" && name != "_POST") return false;
  super = name;
  int keyE = P.exprs[target].b;
  if (P.exprs[keyE].kind == EK::Lit && P.exprs[keyE].lit == 1) key = P.exprs[keyE].text;
  else key = P.slice(keyE);
  return true;
}

static string defaultDisplayFromRhs(Parser& P, int rhs) {
  if (P.exprs[rhs].kind == EK::Binary && P.exprs[rhs].text == "??") {
    int r = P.exprs[rhs].b;
    if (P.exprs[r].kind == EK::Lit && P.exprs[r].lit == 1) return P.exprs[r].text;
    return P.slice(r);
  }
  return "";
}

static Bi buildAssignExplain(Engine& E, int e, const Value& v) {
  Expr& a = E.P.exprs[e];
  string tname;
  if (E.P.exprs[a.a].kind == EK::Var) tname = "$" + E.P.exprs[a.a].text;
  else tname = E.P.slice(a.a);
  string super, key;
  Bi ex;
  if (matchSuperRead(E.P, a.b, super, key)) {
    bool isGet = (super == "_GET");
    bool hasDefault = E.P.exprs[a.b].kind == EK::Binary && E.P.exprs[a.b].text == "??";
    string defDisp = defaultDisplayFromRhs(E.P, a.b);
    bool exists = isGet ? E.getA->has(key) : E.postA->has(key);
    if (isGet) {
      if (exists) {
        ex.en = "`$_GET['" + key + "']` reads `" + key + "` from the URL query string — the browser sent `" + Engine::toStr(v) + "` — and stores it in `" + tname + "`.";
        ex.zhHans = "`$_GET['" + key + "']` 从 URL 查询参数里读出 `" + key + " = " + Engine::toStr(v) + "`，存进 `" + tname + "`。";
        ex.zhHant = "`$_GET['" + key + "']` 從 URL 查詢字串裡讀出 `" + key + " = " + Engine::toStr(v) + "`，存進 `" + tname + "`。";
      } else if (hasDefault) {
        ex.en = "`$_GET['" + key + "']` looks in the URL query string, but `" + key + "` wasn't sent — so `??` falls back to the default " + quoteDisplay(defDisp) + " and stores it in `" + tname + "`.";
        ex.zhHans = "`$_GET['" + key + "']` 去 URL 查询参数里找 `" + key + "`，但这次没有传——`??` 退回默认值 " + quoteDisplay(defDisp) + "，存进 `" + tname + "`。";
        ex.zhHant = "`$_GET['" + key + "']` 去 URL 查詢字串裡找 `" + key + "`，但這次沒有傳——`??` 退回預設值 " + quoteDisplay(defDisp) + "，存進 `" + tname + "`。";
      } else {
        ex.en = "`$_GET['" + key + "']` looks in the URL query string for `" + key + "`, which wasn't sent, so `" + tname + "` becomes null.";
        ex.zhHans = "URL 查询参数里没有 `" + key + "`，所以 `" + tname + "` 得到 null。";
        ex.zhHant = "URL 查詢字串裡沒有 `" + key + "`，所以 `" + tname + "` 得到 null。";
      }
    } else {
      string shownVal = quoteDisplay(Engine::toStr(v));
      if (exists) {
        ex.en = "`$_POST['" + key + "']` reads the `" + key + "` field from the submitted form body (it holds " + shownVal + "), and stores it in `" + tname + "`.";
        ex.zhHans = "`$_POST['" + key + "']` 从提交的表单请求体里读出 `" + key + "` 字段（值是 " + shownVal + "），存进 `" + tname + "`。";
        ex.zhHant = "`$_POST['" + key + "']` 從送出的表單請求主體裡讀出 `" + key + "` 欄位（值是 " + shownVal + "），存進 `" + tname + "`。";
      } else if (hasDefault) {
        ex.en = "The form didn't include a `" + key + "` field, so `??` uses the default " + quoteDisplay(defDisp) + " and stores it in `" + tname + "`.";
        ex.zhHans = "表单里没有 `" + key + "` 字段，`??` 使用默认值 " + quoteDisplay(defDisp) + "，存进 `" + tname + "`。";
        ex.zhHant = "表單裡沒有 `" + key + "` 欄位，`??` 使用預設值 " + quoteDisplay(defDisp) + "，存進 `" + tname + "`。";
      } else {
        ex.en = "The form didn't include a `" + key + "` field, so `" + tname + "` becomes null.";
        ex.zhHans = "表单里没有 `" + key + "` 字段，所以 `" + tname + "` 得到 null。";
        ex.zhHant = "表單裡沒有 `" + key + "` 欄位，所以 `" + tname + "` 得到 null。";
      }
    }
    return ex;
  }
  string valDisp = Engine::formatValue(v);
  if (a.text == ".=") {
    ex.en = "Appends " + valDisp + " to `" + tname + "`.";
    ex.zhHans = "把 " + valDisp + " 追加到 `" + tname + "` 后面。";
    ex.zhHant = "把 " + valDisp + " 附加到 `" + tname + "` 後面。";
  } else {
    ex.en = "Stores " + valDisp + " in `" + tname + "`.";
    ex.zhHans = "把 " + valDisp + " 存进 `" + tname + "`。";
    ex.zhHant = "把 " + valDisp + " 存進 `" + tname + "`。";
  }
  return ex;
}

static Bi genericExprExplain(Engine& E, int e) {
  Expr& x = E.P.exprs[e];
  Bi b;
  string src = truncChars(E.P.slice(e), 60);
  if (x.kind == EK::Call) {
    b.en = "Calls `" + x.text + "()`.";
    b.zhHans = "调用 `" + x.text + "()`。";
    b.zhHant = "呼叫 `" + x.text + "()`。";
  } else if (x.kind == EK::Method) {
    b.en = "Runs `" + src + "`.";
    b.zhHans = "执行 `" + src + "`。";
    b.zhHant = "執行 `" + src + "`。";
  } else {
    b.en = "Runs `" + src + "`.";
    b.zhHans = "执行 `" + src + "`。";
    b.zhHant = "執行 `" + src + "`。";
  }
  return b;
}

static string gateChecksJson(const vector<GateCheck>& gcs) {
  string checks = "[";
  for (size_t i = 0; i < gcs.size(); ++i) {
    auto& c = gcs[i];
    if (i) checks += ",";
    checks += "{\"condition\":" + jq(c.condition) + ",\"status\":" + jq(c.status) + ",\"detail\":" + jq(c.detail) + ",\"line\":" + jint(c.line) + "}";
  }
  return checks + "]";
}

// ---------- statement execution ----------
static void execStmt(Engine& E, int si);
static void execExprStmt(Engine& E, int si);
static void execEcho(Engine& E, int si);
static void execIf(Engine& E, int si);
static void execWhile(Engine& E, int si);
static void execReturn(Engine& E, int si);

inline Value Engine::callUserFunction(int fstmt, vector<Value>& argv, int line) {
  Stmt& f = P.stmts[fstmt];
  if (scopes.size() > 24) {
    runtimeError(line, "Too many nested function calls — stopping here.", "函数嵌套调用太深，先停在这里。", "函式巢狀呼叫太深，先停在這裡。");
    return vNull();
  }
  scopes.push_back({});
  for (size_t i = 0; i < f.params.size(); ++i) scopes.back()[f.params[i]] = i < argv.size() ? argv[i] : vNull();
  int body = f.a;
  if (body >= 0) {
    if (P.stmts[body].kind == SK::Block) {
      for (int b : P.stmts[body].body) {
        execStmt(*this, b);
        if (sig != SNone) break;
      }
    } else execStmt(*this, body);
  }
  Value ret = (sig == SReturn) ? returnValue : vNull();
  scopes.pop_back();
  if (sig == SReturn) { sig = SNone; returnValue = vNull(); }
  return ret;
}

static void execExprStmt(Engine& E, int si) {
  Stmt& s = E.P.stmts[si];
  beginStep(E, s.line);
  size_t beforeFilters = E.filterStages.size();
  int e = s.a;
  Value v = E.eval(e);
  if (E.sig != Engine::SNone) {
    finalizeOnSignal(E);
    return;
  }
  if (E.ctx().hasOverride) {
    finalizeOverride(E);
    return;
  }
  if (E.filterStages.size() > beforeFilters) {
    string target;
    if (E.P.exprs[e].kind == EK::Assign) {
      int t = E.P.exprs[e].a;
      if (E.P.exprs[t].kind == EK::Var) target = "$" + E.P.exprs[t].text;
      else target = E.P.slice(t);
    }
    Bi ex = buildFilterExplain(E, (int)beforeFilters, target);
    Bi tip = {"Clean input early, and escape again on the way out — `htmlspecialchars()` is the standard tool for output.", "输入要尽早清洗，输出前再转义一次——`htmlspecialchars()` 是输出转义的标准做法。", "輸入要盡早清理，輸出前再跳脫一次——`htmlspecialchars()` 是輸出跳脫的標準做法。"};
    finalizeStep(E, "sanitize", ex, true, tip);
    return;
  }
  if (E.P.exprs[e].kind == EK::Assign) {
    Bi ex = buildAssignExplain(E, e, v);
    string sup, key;
    bool hasTip = false;
    Bi tip;
    if (matchSuperRead(E.P, E.P.exprs[e].b, sup, key)) {
      hasTip = true;
      if (sup == "_GET") tip = {"GET data rides in the URL — visible, bookmarkable, and fine for search and filters, but never for passwords.", "GET 参数会出现在地址栏里——可以收藏、适合搜索和筛选，但千万别用来传密码。", "GET 參數會出現在網址列裡——可以加入書籤、適合搜尋和篩選，但千萬別用來傳密碼。"};
      else tip = {"POST data travels in the request body, out of the URL bar — the right place for logins and form submissions.", "POST 数据放在请求体里传输，不出现在地址栏——登录、表单提交适合用它。", "POST 資料放在請求主體裡傳送，不會出現在網址列——登入、表單提交適合用它。"};
    }
    finalizeStep(E, "assign", ex, hasTip, tip);
    return;
  }
  Bi gex = genericExprExplain(E, e);
  finalizeStep(E, "exprstmt", gex, false, Bi());
}

static void execEcho(Engine& E, int si) {
  Stmt& s = E.P.stmts[si];
  beginStep(E, s.line);
  string text;
  for (int e : s.args) {
    Value v = E.eval(e);
    if (E.sig != Engine::SNone) { finalizeOnSignal(E); return; }
    text += Engine::toStr(v);
  }
  E.appendOutput(text, false, s.line, true);
  Bi ex;
  string shown = quoteDisplay(truncChars(text, 60));
  ex.en = "`echo` writes " + shown + " into the HTTP response body. The browser receives it with a `200 OK` and renders it as the page.";
  ex.zhHans = "`echo` 把 " + shown + " 写进 HTTP 响应正文。浏览器收到 `200 OK` 后，把它当作页面内容显示出来。";
  ex.zhHant = "`echo` 把 " + shown + " 寫進 HTTP 回應主體。瀏覽器收到 `200 OK` 後，把它當作頁面內容顯示出來。";
  Bi tip = {"Anything you echo goes straight to the user — escape user text with htmlspecialchars() first so it can't become HTML or JavaScript.", "echo 的内容会直接发给用户——输出用户文本前先用 htmlspecialchars() 转义，别让它变成 HTML 或 JavaScript。", "echo 的內容會直接送給使用者——輸出使用者文字前先用 htmlspecialchars() 跳脫，別讓它變成 HTML 或 JavaScript。"};
  finalizeStep(E, "echo", ex, true, tip);
}

static void execIf(Engine& E, int si) {
  Stmt& s = E.P.stmts[si];
  beginStep(E, s.line);
  Value testV = E.eval(s.a);
  if (E.sig != Engine::SNone) { finalizeOnSignal(E); return; }
  bool truthy = Engine::isTruthy(testV);
  bool guard = stmtContainsDie(E.P, s.b);
  string condText = E.P.slice(s.a);
  if (guard) {
    GateCheck g;
    g.condition = condText;
    g.status = truthy ? "blocked" : "pass";
    g.detail = truthy ? "true" : "false";
    g.line = s.line;
    E.gateChecks.push_back(g);
    if (!E.spawned["gate"]) E.emitSpawn("gate", E.jsonGate());
    else E.emitUpdate("gate", "{\"status\":" + jq(g.status) + ",\"checks\":" + gateChecksJson(E.gateChecks) + "}");
    E.emitConnect("gate-server", "gate", "server", truthy ? "✗ blocked" : "✓ passed", truthy ? "rose" : "emerald", truthy ? "error" : "ok", truthy, "out", "in-top");
    Bi ex;
    if (!truthy) {
      ex.en = "The validation gate checks `" + condText + "` — it's false, so the gate stamps ✓ and lets the request through.";
      ex.zhHans = "校验门检查 `" + condText + "`——结果是 false，校验通过，请求放行。";
      ex.zhHant = "驗證閘門檢查 `" + condText + "`——結果是 false，驗證通過，請求放行。";
    } else {
      ex.en = "The validation gate checks `" + condText + "` — it's true, so the gate slams shut and the script takes the error path.";
      ex.zhHans = "校验门检查 `" + condText + "`——结果是 true，校验不通过，校验门拦下请求，脚本走错误分支。";
      ex.zhHant = "驗證閘門檢查 `" + condText + "`——結果是 true，驗證不通過，閘門攔下請求，指令碼走錯誤分支。";
    }
    Bi tip = {"Validate at the gate: stop bad input before it reaches the database or gets echoed back.", "在门口就把关：坏数据要在进数据库、回到页面之前拦住。", "在門口就把關：壞資料要在進資料庫、回到頁面之前攔住。"};
    finalizeStep(E, "guard", ex, true, tip);
    if (truthy) execStmt(E, s.b);
    else if (s.c >= 0) execStmt(E, s.c);
    return;
  }
  Bi ex;
  if (truthy) {
    ex.en = "Checks `" + condText + "` — it's true, so the matching branch runs.";
    ex.zhHans = "判断 `" + condText + "`——结果为 true，执行对应的分支。";
    ex.zhHant = "判斷 `" + condText + "`——結果為 true，執行對應的分支。";
  } else {
    ex.en = "Checks `" + condText + "` — it's false, so this branch is skipped" + (s.c >= 0 ? " and the else branch runs." : ".");
    ex.zhHans = "判断 `" + condText + "`——结果为 false，跳过这个分支" + (s.c >= 0 ? "，改走 else 分支。" : "。");
    ex.zhHant = "判斷 `" + condText + "`——結果為 false，跳過這個分支" + (s.c >= 0 ? "，改走 else 分支。" : "。");
  }
  finalizeStep(E, "branch", ex, false, Bi());
  if (truthy) execStmt(E, s.b);
  else if (s.c >= 0) execStmt(E, s.c);
}

static void execWhile(Engine& E, int si) {
  Stmt& s = E.P.stmts[si];
  int iterations = 0;
  while (true) {
    if (E.sig != Engine::SNone) return;
    beginStep(E, s.line);
    Value t = E.eval(s.a);
    if (E.sig != Engine::SNone) { finalizeOnSignal(E); return; }
    bool truthy = Engine::isTruthy(t);
    string condText = E.P.slice(s.a);
    if (!truthy) {
      Bi ex;
      ex.en = "Checks `" + condText + "` — it's false, so the loop ends.";
      ex.zhHans = "判断 `" + condText + "`——结果为 false，循环结束。";
      ex.zhHant = "判斷 `" + condText + "`——結果為 false，迴圈結束。";
      finalizeStep(E, "loop", ex, false, Bi());
      return;
    }
    iterations++;
    if (iterations > 200) {
      E.runtimeError(s.line,
        "This loop has run 200 times — stopping here so the animation stays safe. Is the condition ever going to be false?",
        "这个循环已经跑了 200 次，为了不让演示卡住先停在这里。检查一下循环条件是不是永远不会变成 false。",
        "這個迴圈已經跑了 200 次，為了不讓示範卡住先停在這裡。檢查一下迴圈條件是不是永遠不會變成 false。");
      finalizeOnSignal(E);
      return;
    }
    Bi ex;
    ex.en = "Checks `" + condText + "` — still true, so the loop body runs again (round " + std::to_string(iterations) + ").";
    ex.zhHans = "判断 `" + condText + "`——仍为 true，循环体再执行一次（第 " + std::to_string(iterations) + " 轮）。";
    ex.zhHant = "判斷 `" + condText + "`——仍為 true，迴圈主體再執行一次（第 " + std::to_string(iterations) + " 輪）。";
    finalizeStep(E, "loop", ex, false, Bi());
    execStmt(E, s.b);
  }
}

static void execReturn(Engine& E, int si) {
  Stmt& s = E.P.stmts[si];
  beginStep(E, s.line);
  Value v = s.a >= 0 ? E.eval(s.a) : vNull();
  if (E.sig != Engine::SNone) { finalizeOnSignal(E); return; }
  E.returnValue = v;
  E.sig = Engine::SReturn;
  Bi ex;
  string shown = Engine::formatValue(v);
  if (s.a >= 0) {
    ex.en = "Returns " + shown + " to the code that called this function.";
    ex.zhHans = "把 " + shown + " 返回给调用这个函数的代码。";
    ex.zhHant = "把 " + shown + " 傳回給呼叫這個函式的程式碼。";
  } else {
    ex.en = "Returns control to the caller (no value).";
    ex.zhHans = "结束当前函数，返回调用处（没有返回值）。";
    ex.zhHant = "結束目前函式，回到呼叫處（沒有傳回值）。";
  }
  finalizeStep(E, "return", ex, false, Bi());
}

static void execStmt(Engine& E, int si) {
  if (E.sig != Engine::SNone) return;
  Stmt& s = E.P.stmts[si];
  switch (s.kind) {
    case SK::Block:
      for (int b : s.body) { execStmt(E, b); if (E.sig != Engine::SNone) break; }
      return;
    case SK::Function:
      return;
    case SK::Expr: execExprStmt(E, si); return;
    case SK::Echo: execEcho(E, si); return;
    case SK::If: execIf(E, si); return;
    case SK::While: execWhile(E, si); return;
    case SK::Return: execReturn(E, si); return;
  }
}

static void runProgram(Engine& E) {
  for (int si : E.P.stmts[E.P.root].body) {
    if (E.P.stmts[si].kind == SK::Function) continue;
    execStmt(E, si);
    if (E.sig != Engine::SNone) break;
  }
  if (E.sig == Engine::SReturn) { E.sig = Engine::SNone; }
  if (E.sig == Engine::SNone && !E.steps.empty()) {
    beginStep(E, E.lastLine);
    E.serverStatus = "done";
    E.emitUpdate("server", "{\"status\":\"done\",\"line\":null}");
    Bi ex;
    ex.en = "Script finished — every line ran and the response is on its way back to the browser.";
    ex.zhHans = "脚本执行完毕——每一行都跑完了，响应正在返回浏览器的路上。";
    ex.zhHant = "指令碼執行完畢——每一行都跑完了，回應正在傳回瀏覽器的路上。";
    finalizeStep(E, "done", ex, false, Bi());
  }
}

// ---------- static structure scan (preview) ----------
struct GuardInfo { string condition; int line = 0; };
struct SanInfo { string fn, arg; int line = 0; };
struct CookiePrev { string name; };
struct StructScan {
  bool hasGate = false, hasFilter = false, hasSession = false, hasSessionStart = false;
  bool hasMysql = false, hasSql = false, hasResponse = false;
  string dbName = "demo_app";
  string dbTable = "users";
  vector<string> dbColumns = {"id", "name", "email"};
  vector<SanInfo> sanitizers;
  vector<CookiePrev> cookies;
  vector<GuardInfo> guards;
  string sqlText;
  int sqlSlots = 0;
  std::map<int, vector<string>> lineNodes;
};

struct Scanner {
  Engine& E;
  StructScan sc;
  explicit Scanner(Engine& e) : E(e) {}

  void lineNode(int line, const string& n) {
    auto& v = sc.lineNodes[line];
    if (std::find(v.begin(), v.end(), n) == v.end()) v.push_back(n);
  }

  void applyInsertInfo(const string& sql) {
    ParsedInsert pi = parseInsertSql(sql);
    if (!pi.ok) return;
    sc.dbTable = pi.table;
    if (!pi.columns.empty()) {
      vector<string> cs;
      cs.push_back("id");
      for (auto& c : pi.columns) {
        string t = trimCopy(c);
        while (!t.empty() && t.front() == '`') t.erase(t.begin());
        while (!t.empty() && t.back() == '`') t.pop_back();
        if (!t.empty() && t != "id") cs.push_back(t);
      }
      if (cs.size() > 1) sc.dbColumns = cs;
    }
  }

  void scanExpr(int e) {
    if (e < 0) return;
    Expr& x = E.P.exprs[e];
    SanInfo pendingSan;
    bool hasPendingSan = false;
    switch (x.kind) {
      case EK::Call: {
        string fn = lower(x.text);
        if (fn == "trim" || fn == "ltrim" || fn == "rtrim" || fn == "htmlspecialchars") {
          pendingSan.fn = fn;
          pendingSan.arg = x.args.empty() ? "" : E.P.slice(x.args[0]);
          pendingSan.line = x.line;
          hasPendingSan = true;
          sc.hasFilter = true;
          lineNode(x.line, "filter");
        } else if (fn == "session_start") {
          sc.hasSession = true;
          sc.hasSessionStart = true;
          lineNode(x.line, "session");
        } else if (fn == "setcookie") {
          CookiePrev c;
          if (!x.args.empty() && E.P.exprs[x.args[0]].kind == EK::Lit && E.P.exprs[x.args[0]].lit == 1) c.name = E.P.exprs[x.args[0]].text;
          else c.name = "cookie";
          sc.cookies.push_back(c);
          lineNode(x.line, "browser");
        } else if (fn == "die" || fn == "exit") {
          sc.hasResponse = true;
          lineNode(x.line, "response");
        }
        break;
      }
      case EK::Method: {
        string m = lower(x.text);
        if (m == "prepare") {
          sc.hasSql = true;
          sc.hasMysql = true;
          lineNode(x.line, "sql");
          lineNode(x.line, "mysql");
          if (!x.args.empty() && E.P.exprs[x.args[0]].kind == EK::Lit && E.P.exprs[x.args[0]].lit == 1) {
            sc.sqlText = E.P.exprs[x.args[0]].text;
            sc.sqlSlots = countPlaceholders(sc.sqlText);
            applyInsertInfo(sc.sqlText);
          }
        } else if (m == "bind_param") {
          sc.hasSql = true;
          lineNode(x.line, "sql");
        } else if (m == "execute") {
          if (sc.hasSql) lineNode(x.line, "sql");
          lineNode(x.line, "mysql");
        } else if (m == "query") {
          sc.hasMysql = true;
          lineNode(x.line, "mysql");
          if (!x.args.empty() && E.P.exprs[x.args[0]].kind == EK::Lit && E.P.exprs[x.args[0]].lit == 1) applyInsertInfo(E.P.exprs[x.args[0]].text);
        } else if (m == "close") {
          lineNode(x.line, "mysql");
          if (sc.hasSql) lineNode(x.line, "sql");
        }
        break;
      }
      case EK::New: {
        if (lower(x.text) == "mysqli") {
          sc.hasMysql = true;
          lineNode(x.line, "mysql");
          if (x.args.size() > 3 && E.P.exprs[x.args[3]].kind == EK::Lit && E.P.exprs[x.args[3]].lit == 1) sc.dbName = E.P.exprs[x.args[3]].text;
        }
        break;
      }
      case EK::Index: {
        if (E.P.exprs[x.a].kind == EK::Var) {
          string n = E.P.exprs[x.a].text;
          if (n == "_GET" || n == "_POST") {
            lineNode(x.line, "browser");
            lineNode(x.line, "server");
          } else if (n == "_SESSION") {
            sc.hasSession = true;
            lineNode(x.line, "session");
          } else if (n == "_COOKIE") lineNode(x.line, "browser");
        }
        break;
      }
      case EK::Var: {
        if (x.text == "_SESSION") { sc.hasSession = true; lineNode(x.line, "session"); }
        else if (x.text == "_GET" || x.text == "_POST") { lineNode(x.line, "browser"); lineNode(x.line, "server"); }
        break;
      }
      case EK::Assign: {
        if (E.P.exprs[x.a].kind == EK::Index && E.P.exprs[E.P.exprs[x.a].a].kind == EK::Var && E.P.exprs[E.P.exprs[x.a].a].text == "_SESSION") {
          sc.hasSession = true;
          lineNode(x.line, "session");
        }
        break;
      }
      default: break;
    }
    scanExpr(x.a);
    scanExpr(x.b);
    scanExpr(x.c);
    for (int a : x.args) scanExpr(a);
    for (auto& it : x.items) { scanExpr(it.key); scanExpr(it.val); }
    if (hasPendingSan) sc.sanitizers.push_back(pendingSan);
  }

  void scanStmt(int si) {
    if (si < 0) return;
    Stmt& s = E.P.stmts[si];
    if (s.kind == SK::Block) {
      for (int b : s.body) scanStmt(b);
      return;
    }
    if (s.kind == SK::Function) {
      scanStmt(s.a);
      return;
    }
    lineNode(s.line, "server");
    switch (s.kind) {
      case SK::Expr: scanExpr(s.a); break;
      case SK::Echo:
        sc.hasResponse = true;
        lineNode(s.line, "response");
        for (int a : s.args) scanExpr(a);
        break;
      case SK::If:
        if (stmtContainsDie(E.P, s.b)) {
          sc.hasGate = true;
          GuardInfo g;
          g.condition = E.P.slice(s.a);
          g.line = s.line;
          sc.guards.push_back(g);
          lineNode(s.line, "gate");
        }
        scanExpr(s.a);
        scanStmt(s.b);
        scanStmt(s.c);
        break;
      case SK::While:
        scanExpr(s.a);
        scanStmt(s.b);
        break;
      case SK::Return: scanExpr(s.a); break;
      default: break;
    }
  }
};

// ---------- preview builders ----------
static string previewBrowserJson(Engine& E, Scanner& S) {
  vector<CookieItem> pcs;
  for (auto& c : S.sc.cookies) {
    bool dup = false;
    for (auto& q : pcs) if (q.name == c.name) dup = true;
    if (!dup) {
      CookieItem it;
      it.name = c.name;
      it.value = "…";
      it.ttl = "pending";
      it.pending = true;
      pcs.push_back(it);
    }
  }
  string url = "/index.php";
  if (!E.getIn.empty()) {
    url += "?";
    for (size_t i = 0; i < E.getIn.size(); ++i) {
      if (i) url += "&";
      url += urlEncode(E.getIn[i].first) + "=" + urlEncode(E.getIn[i].second);
    }
  }
  return "{\"kind\":\"browser\",\"url\":" + jq(url) + ",\"method\":" + jq(E.postIn.empty() ? "GET" : "POST") + ",\"query\":" + E.jsonQueryPairs(E.getIn) + ",\"post\":" + E.jsonQueryPairs(E.postIn) + ",\"cookies\":" + E.jsonCookies(pcs) + "}";
}

static string previewGateJson(Scanner& S) {
  string ck = "[";
  for (size_t i = 0; i < S.sc.guards.size(); ++i) {
    if (i) ck += ",";
    ck += "{\"condition\":" + jq(S.sc.guards[i].condition) + ",\"status\":\"idle\",\"detail\":\"\",\"line\":" + jint(S.sc.guards[i].line) + "}";
  }
  ck += "]";
  return "{\"kind\":\"gate\",\"status\":\"idle\",\"checks\":" + ck + "}";
}

static string previewFilterJson(Scanner& S) {
  string st = "[";
  for (size_t i = 0; i < S.sc.sanitizers.size(); ++i) {
    auto& s = S.sc.sanitizers[i];
    if (i) st += ",";
    st += "{\"fn\":" + jq(s.fn) + ",\"raw\":null,\"out\":null,\"removed\":null,\"arg\":" + jq(s.arg) + ",\"line\":" + jint(s.line) + ",\"pending\":true}";
  }
  st += "]";
  return "{\"kind\":\"filter\",\"status\":\"idle\",\"stages\":" + st + "}";
}

static string previewSqlJson(Scanner& S) {
  string slots = "[";
  for (int i = 0; i < S.sc.sqlSlots; ++i) {
    if (i) slots += ",";
    slots += "{\"type\":null,\"value\":null,\"filled\":false}";
  }
  slots += "]";
  return "{\"kind\":\"sql\",\"sql\":" + jq(S.sc.sqlText) + ",\"slots\":" + slots + ",\"status\":\"idle\"}";
}

static string previewMysqlJson(Scanner& S) {
  return "{\"kind\":\"mysql\",\"database\":" + jq(S.sc.dbName) + ",\"table\":" + jq(S.sc.dbTable) + ",\"columns\":" + jsonStrArray(S.sc.dbColumns) + ",\"rows\":[],\"status\":\"idle\",\"error\":null}";
}

// ---------- full analysis ----------
static string analyzeCode(const string& code, const string& inputsJson) {
  Lexer lex(code);
  lex.run();
  Parser parser(code, std::move(lex.out));
  parser.parseProgram();
  Engine engine(code, parser);
  engine.init(inputsJson);
  runProgram(engine);

  Scanner scanner(engine);
  scanner.scanStmt(parser.root);

  string out = "{";
  out += "\"parseErrors\":[";
  for (size_t i = 0; i < parser.errors.size(); ++i) {
    if (i) out += ",";
    out += "{\"line\":" + jint(parser.errors[i].line) + ",\"message\":" + jq(parser.errors[i].message) + ",\"friendly\":{\"en\":" + jq(parser.errors[i].en) + ",\"zhHans\":" + jq(parser.errors[i].zhHans) + ",\"zhHant\":" + jq(parser.errors[i].zhHant) + "}}";
  }
  out += "],";

  // base graph
  out += "\"base\":{\"nodes\":[{\"id\":\"browser\",\"data\":" + engine.jsonBrowserBase() + "},{\"id\":\"server\",\"data\":" + engine.jsonServerIdle() + "}],\"edges\":[";
  out += Engine::makeEdgeJson("http", "browser", "server", "HTTP request", "sky", "idle", false, "out", "in-left");
  out += "]},";

  // preview graph
  out += "\"preview\":{\"nodes\":[";
  out += "{\"id\":\"browser\",\"data\":" + previewBrowserJson(engine, scanner) + "},";
  out += "{\"id\":\"server\",\"data\":" + engine.jsonServerIdle() + "}";
  if (scanner.sc.hasGate) out += ",{\"id\":\"gate\",\"data\":" + previewGateJson(scanner) + "}";
  if (scanner.sc.hasFilter) out += ",{\"id\":\"filter\",\"data\":" + previewFilterJson(scanner) + "}";
  if (scanner.sc.hasSession) out += ",{\"id\":\"session\",\"data\":{\"kind\":\"session\",\"id\":\"\",\"status\":\"idle\",\"slots\":[]}}";
  if (scanner.sc.hasSql) out += ",{\"id\":\"sql\",\"data\":" + previewSqlJson(scanner) + "}";
  if (scanner.sc.hasMysql) out += ",{\"id\":\"mysql\",\"data\":" + previewMysqlJson(scanner) + "}";
  if (scanner.sc.hasResponse) out += ",{\"id\":\"response\",\"data\":{\"kind\":\"response\",\"status\":200,\"lines\":[],\"halted\":false}}";
  out += "],\"edges\":[";
  out += Engine::makeEdgeJson("http", "browser", "server", "HTTP request", "sky", "idle", false, "out", "in-left");
  if (scanner.sc.hasGate) out += "," + Engine::makeEdgeJson("gate-server", "gate", "server", "validation", "slate", "idle", true, "out", "in-top");
  if (scanner.sc.hasMysql) out += "," + Engine::makeEdgeJson("db-link", "server", "mysql", "MySQL", "amber", "idle", true, "out-right", "in");
  if (scanner.sc.hasSql) out += "," + Engine::makeEdgeJson("prepare-link", "server", "sql", "prepare()", "rose", "idle", true, "out-bottom", "in");
  if (scanner.sc.hasSql) out += "," + Engine::makeEdgeJson("exec-link", "sql", "mysql", "execute()", "rose", "idle", true, "out", "in");
  if (scanner.sc.hasResponse) out += "," + Engine::makeEdgeJson("response-link", "server", "response", "HTTP response", "lime", "idle", true, "out-right", "in");
  out += "]},";

  // trace
  out += "\"trace\":{\"steps\":[";
  for (size_t i = 0; i < engine.steps.size(); ++i) {
    if (i) out += ",";
    out += engine.steps[i];
  }
  out += "]},";

  // merged line map
  std::map<int, vector<string>> merged = scanner.sc.lineNodes;
  for (auto& kv : engine.lineNodes) {
    auto& v = merged[kv.first];
    for (auto& n : kv.second) if (std::find(v.begin(), v.end(), n) == v.end()) v.push_back(n);
  }
  out += "\"lineMap\":{";
  bool firstLine = true;
  for (auto& kv : merged) {
    if (!firstLine) out += ",";
    firstLine = false;
    out += jq(std::to_string(kv.first)) + ":" + jsonStrArray(kv.second);
  }
  out += "}}";
  return out;
}

} // namespace pfs

extern "C" __attribute__((export_name("engine_analyze"))) const char* engine_analyze(const char* code, const char* inputsJson) {
  static std::string g_result;
  g_result = pfs::analyzeCode(code ? code : "", inputsJson ? inputsJson : "{}");
  return g_result.c_str();
}
