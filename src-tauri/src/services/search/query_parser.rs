use std::collections::BTreeSet;

use crate::models::{ParsedSearchQuery, SearchCondition};
use crate::services::search::query_validator::{
    parse_bool_value, parse_date_condition, parse_duration_condition, parse_has_value,
    parse_priority_value, parse_status_value, validate_ast_limits,
};

#[derive(Debug, Clone, PartialEq, Eq)]
enum Token {
    LParen,
    RParen,
    And,
    Or,
    Not,
    Term {
        text: String,
        quoted: bool,
        negated: bool,
    },
    Operator {
        name: String,
        value: String,
        negated: bool,
    },
}

pub fn parse_search_query(raw_query: &str, use_advanced_syntax: bool) -> ParsedSearchQuery {
    let trimmed = raw_query.trim();
    if trimmed.is_empty() {
        return ParsedSearchQuery {
            raw_query: raw_query.to_string(),
            normalized_query: String::new(),
            is_valid: true,
            error: None,
            warnings: Vec::new(),
            highlight_terms: Vec::new(),
            operators_detected: Vec::new(),
            ast: None,
        };
    }

    if !use_advanced_syntax {
        let terms: Vec<SearchCondition> = trimmed
            .split_whitespace()
            .map(|word| SearchCondition::Text(word.to_string()))
            .collect();
        let highlight_terms: Vec<String> = trimmed
            .split_whitespace()
            .map(|word| word.to_string())
            .collect();
        let ast = if terms.len() == 1 {
            terms.into_iter().next()
        } else {
            Some(SearchCondition::And(terms))
        };
        return ParsedSearchQuery {
            raw_query: raw_query.to_string(),
            normalized_query: trimmed.to_string(),
            is_valid: true,
            error: None,
            warnings: Vec::new(),
            highlight_terms,
            operators_detected: Vec::new(),
            ast,
        };
    }

    let tokens = match tokenize(trimmed) {
        Ok(tokens) => tokens,
        Err(err) => {
            return ParsedSearchQuery {
                raw_query: raw_query.to_string(),
                normalized_query: trimmed.to_string(),
                is_valid: false,
                error: Some(err),
                warnings: Vec::new(),
                highlight_terms: Vec::new(),
                operators_detected: Vec::new(),
                ast: None,
            };
        }
    };

    if tokens.is_empty() {
        return ParsedSearchQuery {
            raw_query: raw_query.to_string(),
            normalized_query: String::new(),
            is_valid: true,
            error: None,
            warnings: Vec::new(),
            highlight_terms: Vec::new(),
            operators_detected: Vec::new(),
            ast: None,
        };
    }

    let mut parser = Parser {
        tokens: &tokens,
        pos: 0,
        operators: BTreeSet::new(),
    };

    match parser.parse_expression() {
        Ok(ast) => {
            if let Some(remaining) = parser.peek() {
                let err = match remaining {
                    Token::RParen => "Unmatched closing parenthesis ')' in search query.".to_string(),
                    _ => "Unexpected trailing token in search query.".to_string(),
                };
                return ParsedSearchQuery {
                    raw_query: raw_query.to_string(),
                    normalized_query: trimmed.to_string(),
                    is_valid: false,
                    error: Some(err),
                    warnings: Vec::new(),
                    highlight_terms: Vec::new(),
                    operators_detected: Vec::new(),
                    ast: None,
                };
            }

            let mut node_count = 0usize;
            if let Err(err) = validate_ast_limits(&ast, 1, &mut node_count) {
                return ParsedSearchQuery {
                    raw_query: raw_query.to_string(),
                    normalized_query: trimmed.to_string(),
                    is_valid: false,
                    error: Some(err),
                    warnings: Vec::new(),
                    highlight_terms: Vec::new(),
                    operators_detected: Vec::new(),
                    ast: None,
                };
            }

            let mut highlight_terms = Vec::new();
            collect_highlight_terms(&ast, false, &mut highlight_terms);

            ParsedSearchQuery {
                raw_query: raw_query.to_string(),
                normalized_query: trimmed.to_string(),
                is_valid: true,
                error: None,
                warnings: Vec::new(),
                highlight_terms,
                operators_detected: parser.operators.into_iter().collect(),
                ast: Some(ast),
            }
        }
        Err(err) => ParsedSearchQuery {
            raw_query: raw_query.to_string(),
            normalized_query: trimmed.to_string(),
            is_valid: false,
            error: Some(err),
            warnings: Vec::new(),
            highlight_terms: Vec::new(),
            operators_detected: Vec::new(),
            ast: None,
        },
    }
}

fn collect_highlight_terms(node: &SearchCondition, negated: bool, out: &mut Vec<String>) {
    match node {
        SearchCondition::Text(t) | SearchCondition::Phrase(t) => {
            if !negated && !t.trim().is_empty() && !out.iter().any(|existing| existing.eq_ignore_ascii_case(t)) {
                out.push(t.clone());
            }
        }
        SearchCondition::Not(inner) => {
            collect_highlight_terms(inner, true, out);
        }
        SearchCondition::And(items) | SearchCondition::Or(items) => {
            for item in items {
                collect_highlight_terms(item, negated, out);
            }
        }
        _ => {}
    }
}

fn tokenize(input: &str) -> Result<Vec<Token>, String> {
    let mut tokens = Vec::new();
    let chars: Vec<char> = input.chars().collect();
    let len = chars.len();
    let mut i = 0usize;

    while i < len {
        let ch = chars[i];
        if ch.is_whitespace() {
            i += 1;
            continue;
        }
        if ch == '(' {
            tokens.push(Token::LParen);
            i += 1;
            continue;
        }
        if ch == ')' {
            tokens.push(Token::RParen);
            i += 1;
            continue;
        }

        if ch == '"' {
            i += 1;
            let start = i;
            while i < len && chars[i] != '"' {
                i += 1;
            }
            if i >= len {
                return Err("Unclosed quote '\"' in search query.".to_string());
            }
            let phrase: String = chars[start..i].iter().collect();
            i += 1;
            if !phrase.trim().is_empty() {
                tokens.push(Token::Term {
                    text: phrase,
                    quoted: true,
                    negated: false,
                });
            }
            continue;
        }

        // Check leading '-' negation (only when followed by non-whitespace)
        let mut negated = false;
        if ch == '-' && i + 1 < len && !chars[i + 1].is_whitespace() && chars[i + 1] != ')' {
            negated = true;
            i += 1;
            if chars[i] == '"' {
                i += 1;
                let start = i;
                while i < len && chars[i] != '"' {
                    i += 1;
                }
                if i >= len {
                    return Err("Unclosed quote '\"' in search query.".to_string());
                }
                let phrase: String = chars[start..i].iter().collect();
                i += 1;
                if !phrase.trim().is_empty() {
                    tokens.push(Token::Term {
                        text: phrase,
                        quoted: true,
                        negated: true,
                    });
                }
                continue;
            }
        }

        // Read word up to whitespace or parens; allow quoted value right after ':' (e.g. project:"Mobile App")
        let word_start = i;
        let mut raw_word = String::new();
        while i < len && !chars[i].is_whitespace() && chars[i] != '(' && chars[i] != ')' {
            if chars[i] == ':' && i + 1 < len && chars[i + 1] == '"' {
                raw_word.push(':');
                i += 2; // skip ':' and opening '"'
                let val_start = i;
                while i < len && chars[i] != '"' {
                    i += 1;
                }
                if i >= len {
                    return Err("Unclosed quote '\"' in operator value.".to_string());
                }
                let val: String = chars[val_start..i].iter().collect();
                i += 1; // skip closing '"'
                let op_name = raw_word.trim_end_matches(':').to_string();
                tokens.push(Token::Operator {
                    name: op_name,
                    value: val,
                    negated,
                });
                raw_word.clear();
                break;
            } else if chars[i] == '"' {
                break;
            } else {
                raw_word.push(chars[i]);
                i += 1;
            }
        }

        if raw_word.is_empty() {
            if i == word_start {
                i += 1;
            }
            continue;
        }

        if !negated {
            match raw_word.as_str() {
                "AND" => {
                    tokens.push(Token::And);
                    continue;
                }
                "OR" => {
                    tokens.push(Token::Or);
                    continue;
                }
                "NOT" => {
                    tokens.push(Token::Not);
                    continue;
                }
                _ => {}
            }
        }

        if let Some((op_raw, val_raw)) = raw_word.split_once(':') {
            let is_alpha_op = !op_raw.is_empty()
                && op_raw.chars().all(|c| c.is_ascii_alphabetic() || c == '_')
                && !op_raw.eq_ignore_ascii_case("http")
                && !op_raw.eq_ignore_ascii_case("https");
            if is_alpha_op {
                tokens.push(Token::Operator {
                    name: op_raw.to_string(),
                    value: val_raw.to_string(),
                    negated,
                });
                continue;
            }
        }

        tokens.push(Token::Term {
            text: raw_word,
            quoted: false,
            negated,
        });
    }

    Ok(tokens)
}

struct Parser<'a> {
    tokens: &'a [Token],
    pos: usize,
    operators: BTreeSet<String>,
}

impl<'a> Parser<'a> {
    fn peek(&self) -> Option<&Token> {
        self.tokens.get(self.pos)
    }

    fn next(&mut self) -> Option<Token> {
        let tok = self.tokens.get(self.pos).cloned();
        if tok.is_some() {
            self.pos += 1;
        }
        tok
    }

    fn parse_expression(&mut self) -> Result<SearchCondition, String> {
        self.parse_or()
    }

    fn parse_or(&mut self) -> Result<SearchCondition, String> {
        let mut items = vec![self.parse_and()?];
        while matches!(self.peek(), Some(Token::Or)) {
            self.next();
            if self.peek().is_none() || matches!(self.peek(), Some(Token::RParen | Token::Or | Token::And)) {
                return Err("Expected a search condition after 'OR'.".to_string());
            }
            items.push(self.parse_and()?);
        }
        if items.len() == 1 {
            Ok(items.into_iter().next().unwrap())
        } else {
            Ok(SearchCondition::Or(items))
        }
    }

    fn parse_and(&mut self) -> Result<SearchCondition, String> {
        let mut items = vec![self.parse_not()?];
        loop {
            if matches!(self.peek(), Some(Token::And)) {
                self.next();
                if self.peek().is_none() || matches!(self.peek(), Some(Token::RParen | Token::And | Token::Or)) {
                    return Err("Expected a search condition after 'AND'.".to_string());
                }
                items.push(self.parse_not()?);
            } else if matches!(
                self.peek(),
                Some(Token::Not | Token::LParen | Token::Term { .. } | Token::Operator { .. })
            ) {
                items.push(self.parse_not()?);
            } else {
                break;
            }
        }
        if items.len() == 1 {
            Ok(items.into_iter().next().unwrap())
        } else {
            Ok(SearchCondition::And(items))
        }
    }

    fn parse_not(&mut self) -> Result<SearchCondition, String> {
        if matches!(self.peek(), Some(Token::Not)) {
            self.next();
            if self.peek().is_none() || matches!(self.peek(), Some(Token::RParen | Token::And | Token::Or)) {
                return Err("Expected a search condition after 'NOT'.".to_string());
            }
            let inner = self.parse_not()?;
            return Ok(SearchCondition::Not(Box::new(inner)));
        }
        self.parse_primary()
    }

    fn parse_primary(&mut self) -> Result<SearchCondition, String> {
        match self.next() {
            Some(Token::LParen) => {
                if matches!(self.peek(), Some(Token::RParen)) {
                    return Err("Empty parentheses '()' are not allowed in search queries.".to_string());
                }
                if self.peek().is_none() {
                    return Err("Unmatched opening parenthesis '(' in search query.".to_string());
                }
                let inner = self.parse_expression()?;
                match self.next() {
                    Some(Token::RParen) => Ok(inner),
                    _ => Err("Unmatched opening parenthesis '(' in search query.".to_string()),
                }
            }
            Some(Token::RParen) => {
                Err("Unmatched closing parenthesis ')' in search query.".to_string())
            }
            Some(Token::And) => Err("Unexpected 'AND' without a preceding condition.".to_string()),
            Some(Token::Or) => Err("Unexpected 'OR' without a preceding condition.".to_string()),
            Some(Token::Not) => Err("Unexpected 'NOT'.".to_string()),
            Some(Token::Term {
                text,
                quoted,
                negated,
            }) => {
                if negated {
                    Ok(SearchCondition::ExcludeText(text))
                } else if quoted {
                    Ok(SearchCondition::Phrase(text))
                } else {
                    Ok(SearchCondition::Text(text))
                }
            }
            Some(Token::Operator {
                name,
                value,
                negated,
            }) => {
                let cond = self.build_operator_condition(&name, &value)?;
                if negated {
                    Ok(SearchCondition::Not(Box::new(cond)))
                } else {
                    Ok(cond)
                }
            }
            None => Err("Unexpected end of search query.".to_string()),
        }
    }

    fn build_operator_condition(&mut self, name: &str, value: &str) -> Result<SearchCondition, String> {
        let op = name.to_ascii_lowercase();
        let trimmed_val = value.trim();
        if trimmed_val.is_empty() {
            return Err(format!("Operator '{op}:' requires a value."));
        }

        match op.as_str() {
            "priority" | "p" => {
                self.operators.insert("priority".to_string());
                Ok(SearchCondition::Priority(parse_priority_value(trimmed_val)?))
            }
            "status" | "is" => {
                self.operators.insert("status".to_string());
                Ok(SearchCondition::Status(parse_status_value(trimmed_val)?))
            }
            "due" => {
                self.operators.insert("due".to_string());
                Ok(SearchCondition::DueDate(parse_date_condition("due", trimmed_val)?))
            }
            "project" => {
                self.operators.insert("project".to_string());
                Ok(SearchCondition::Project(trimmed_val.to_string()))
            }
            "section" => {
                self.operators.insert("section".to_string());
                Ok(SearchCondition::Section(trimmed_val.to_string()))
            }
            "label" | "tag" => {
                self.operators.insert("label".to_string());
                Ok(SearchCondition::Label(
                    trimmed_val.trim_start_matches('#').trim_start_matches('@').to_string(),
                ))
            }
            "recurring" => {
                self.operators.insert("recurring".to_string());
                Ok(SearchCondition::Recurring(parse_bool_value("recurring", trimmed_val)?))
            }
            "has" => {
                self.operators.insert("has".to_string());
                parse_has_value(trimmed_val)
            }
            "favorite" | "fav" => {
                self.operators.insert("favorite".to_string());
                Ok(SearchCondition::Favorite(parse_bool_value("favorite", trimmed_val)?))
            }
            "duration" => {
                self.operators.insert("duration".to_string());
                Ok(SearchCondition::Duration(parse_duration_condition(trimmed_val)?))
            }
            "created" => {
                self.operators.insert("created".to_string());
                Ok(SearchCondition::Created(parse_date_condition("created", trimmed_val)?))
            }
            "completed" => {
                self.operators.insert("completed".to_string());
                Ok(SearchCondition::Completed(parse_date_condition("completed", trimmed_val)?))
            }
            _ => Err(format!(
                "Unknown search operator '{name}:'. Supported operators: priority, status, due, project, section, label, recurring, has, favorite, duration, created, completed."
            )),
        }
    }
}
