use std::ops::Range;

use crate::models::{Project, ProjectCandidate, Section, SectionCandidate};
use crate::services::natural_language::confidence::{is_word_boundary, ranges_overlap, SpanMatch};

#[derive(Debug, Clone)]
pub struct ProjectSectionParseResult {
    pub project_id: Option<SpanMatch<String>>,
    pub resolved_project_name: Option<String>,
    pub project_candidates: Vec<ProjectCandidate>,
    pub section_id: Option<SpanMatch<String>>,
    pub resolved_section_name: Option<String>,
    pub section_candidates: Vec<SectionCandidate>,
    pub warnings: Vec<String>,
    pub unresolved_expressions: Vec<String>,
    pub consumed_ranges: Vec<Range<usize>>,
}

fn trim_clause_tail(slice: &str) -> &str {
    // Stop before next comma/period/semicolon or common metadata connectors
    let stop_chars = [',', '.', ';', '\n'];
    let mut end = slice.len();
    for (idx, ch) in slice.char_indices() {
        if stop_chars.contains(&ch) {
            end = idx;
            break;
        }
    }
    let candidate = slice[..end].trim();
    // Stop at known clause boundaries ("tomorrow", "today", "next ", "for ", "at ", "with ", "tag ", "and mark")
    let lower = candidate.to_ascii_lowercase();
    let stop_markers = [
        " today",
        " tomorrow",
        " yesterday",
        " next ",
        " this ",
        " coming ",
        " at ",
        " by ",
        " for ",
        " in ",
        " under ",
        " into ",
        " every ",
        " remind me",
        " with label",
        " with the ",
        " labels ",
        " tag as",
        " tagged as",
        " add label",
        " and add ",
        " and mark ",
        " high priority",
        " highest priority",
        " urgent",
        " critical",
        " low priority",
        " normal priority",
        " medium priority",
        " p1",
        " p2",
        " p3",
        " p4",
    ];
    let mut cut = candidate.len();
    for marker in stop_markers {
        if let Some(pos) = lower.find(marker) {
            if pos < cut {
                cut = pos;
            }
        }
    }
    candidate[..cut].trim()
}

fn is_non_project_clause(clause: &str) -> bool {
    let lower = clause.trim().to_ascii_lowercase();
    if lower.is_empty() {
        return true;
    }
    if matches!(
        lower.as_str(),
        "inbox"
            | "favorites"
            | "favourites"
            | "today"
            | "tomorrow"
            | "yesterday"
            | "noon"
            | "midnight"
            | "this task"
    ) {
        return true;
    }
    if lower.starts_with("next ")
        || lower.starts_with("this ")
        || lower.starts_with("every ")
        || lower.starts_with("the deadline")
    {
        return true;
    }
    if lower.chars().all(|c| c.is_ascii_digit() || c == '-' || c == '/' || c == ':') {
        return true;
    }
    false
}

fn match_projects_by_phrase<'a>(
    phrase: &str,
    projects: &'a [Project],
) -> Vec<&'a Project> {
    let clean = phrase.trim();
    if clean.is_empty() {
        return Vec::new();
    }
    let lower = clean.to_ascii_lowercase();

    let exact: Vec<&Project> = projects
        .iter()
        .filter(|p| !p.is_archived && p.deleted_at.is_none() && p.name.eq_ignore_ascii_case(clean))
        .collect();
    if !exact.is_empty() {
        return exact;
    }

    // Prefix or whole-word substring match only when phrase >= 2 chars
    if lower.len() >= 2 {
        let prefix: Vec<&Project> = projects
            .iter()
            .filter(|p| {
                !p.is_archived
                    && p.deleted_at.is_none()
                    && p.name.to_ascii_lowercase().starts_with(&lower)
            })
            .collect();
        if !prefix.is_empty() {
            return prefix;
        }

        let contains: Vec<&Project> = projects
            .iter()
            .filter(|p| {
                !p.is_archived
                    && p.deleted_at.is_none()
                    && p.name.to_ascii_lowercase().contains(&lower)
            })
            .collect();
        if !contains.is_empty() {
            return contains;
        }
    }

    Vec::new()
}

fn match_sections_by_phrase<'a>(
    phrase: &str,
    sections: &'a [Section],
    scoped_project_id: Option<&str>,
) -> Vec<&'a Section> {
    let clean = phrase.trim();
    if clean.is_empty() {
        return Vec::new();
    }
    let lower = clean.to_ascii_lowercase();

    let pool: Vec<&Section> = sections
        .iter()
        .filter(|s| scoped_project_id.map(|pid| s.project_id == pid).unwrap_or(true))
        .collect();

    let exact: Vec<&Section> = pool
        .iter()
        .copied()
        .filter(|s| s.name.eq_ignore_ascii_case(clean))
        .collect();
    if !exact.is_empty() {
        return exact;
    }

    if lower.len() >= 3 {
        let partial: Vec<&Section> = pool
            .iter()
            .copied()
            .filter(|s| s.name.to_ascii_lowercase().contains(&lower))
            .collect();
        if !partial.is_empty() {
            return partial;
        }
    }

    Vec::new()
}

pub fn parse_project_and_section(
    text: &str,
    projects: &[Project],
    sections: &[Section],
    default_project_id: Option<&str>,
    default_section_id: Option<&str>,
    blocked_ranges: &[Range<usize>],
) -> ProjectSectionParseResult {
    let lower = text.to_ascii_lowercase();
    let bytes = lower.as_bytes();

    let mut warnings = Vec::new();
    let mut unresolved_expressions = Vec::new();
    let mut consumed_ranges: Vec<Range<usize>> = Vec::new();

    let mut project_match: Option<SpanMatch<String>> = None;
    let mut resolved_project_name: Option<String> = None;
    let mut project_candidates: Vec<ProjectCandidate> = Vec::new();

    let mut section_match: Option<SpanMatch<String>> = None;
    let mut resolved_section_name: Option<String> = None;
    let mut section_candidates: Vec<SectionCandidate> = Vec::new();

    // 1. Explicit section keyword phrases: "under <X> section", "in <X> section", "into <X> section"
    let section_prefixes = [
        "under the ",
        "under ",
        "in the ",
        "in ",
        "into the ",
        "into ",
        "put this in ",
        "put in ",
        "add to the ",
        "add to ",
    ];

    // Check explicit "... section" phrases first so we don't confuse them with project phrases
    let mut explicit_section_phrase: Option<(String, Range<usize>)> = None;
    let mut sec_search = 0;
    while let Some(rel) = lower[sec_search..].find(" section") {
        let sec_kw_pos = sec_search + rel;
        let kw_end = sec_kw_pos + " section".len();
        sec_search = kw_end;

        if is_word_boundary(bytes, sec_kw_pos + 1, kw_end) {
            let before = &lower[..sec_kw_pos];
            let mut best_match: Option<(usize, usize, String, Range<usize>)> = None;
            for prefix in section_prefixes {
                if let Some(pref_pos) = before.rfind(prefix) {
                    let pref_end = pref_pos + prefix.len();
                    if is_word_boundary(bytes, pref_pos, pref_end - 1) {
                        let name_slice = text[pref_end..sec_kw_pos].trim();
                        if !name_slice.is_empty() && name_slice.split_whitespace().count() <= 5 {
                            let range = pref_pos..kw_end;
                            if !blocked_ranges.iter().any(|r| ranges_overlap(r, &range)) {
                                let is_better = match &best_match {
                                    None => true,
                                    Some((best_end, best_len, _, _)) => {
                                        pref_end > *best_end
                                            || (pref_end == *best_end && prefix.len() > *best_len)
                                    }
                                };
                                if is_better {
                                    best_match = Some((
                                        pref_end,
                                        prefix.len(),
                                        name_slice.to_string(),
                                        range,
                                    ));
                                }
                            }
                        }
                    }
                }
            }
            if let Some((_, _, name_slice, range)) = best_match {
                explicit_section_phrase = Some((name_slice, range));
            }
        }
    }

    // 2. Explicit project keyword phrases: "under <X> project", "in <X> project", "for the <X> project", "add to <X>", "move to <X>"
    let project_prefixes = [
        "move this to the ",
        "move this to ",
        "move to the ",
        "move to ",
        "for the ",
        "for ",
        "under the ",
        "under ",
        "in the ",
        "in ",
        "add to the ",
        "add to ",
        "into the ",
        "into ",
    ];

    let mut candidate_project_phrase: Option<(String, Range<usize>, bool)> = None;
    let mut unknown_placement_fallback: Option<String> = None;

    for prefix in project_prefixes {
        let is_placement_prefix = matches!(
            prefix,
            "move this to the "
                | "move this to "
                | "move to the "
                | "move to "
                | "under the "
                | "under "
                | "add to the "
                | "add to "
                | "into the "
                | "into "
        );
        let mut search_from = 0;
        while let Some(rel) = lower[search_from..].find(prefix) {
            let pref_start = search_from + rel;
            let pref_end = pref_start + prefix.len();
            search_from = pref_end;

            if !is_word_boundary(bytes, pref_start, pref_end - 1) {
                continue;
            }
            if let Some((_, ref sec_range)) = explicit_section_phrase {
                if ranges_overlap(sec_range, &(pref_start..pref_end)) {
                    continue;
                }
            }

            let tail = &text[pref_end..];
            let leading_ws = tail.len() - tail.trim_start().len();
            let trimmed_tail = &tail[leading_ws..];
            let trimmed_tail_lower = trimmed_tail.to_ascii_lowercase();
            let clause_start = pref_end + leading_ws;

            // Check known active projects (longest first) directly against trimmed_tail
            let mut sorted_projects: Vec<&Project> = projects
                .iter()
                .filter(|p| !p.is_archived && p.deleted_at.is_none())
                .collect();
            sorted_projects.sort_by(|a, b| b.name.len().cmp(&a.name.len()));

            let mut matched_known = false;
            for proj in &sorted_projects {
                let p_lower = proj.name.to_ascii_lowercase();
                if trimmed_tail_lower.starts_with(&p_lower)
                    && is_word_boundary(trimmed_tail_lower.as_bytes(), 0, p_lower.len())
                {
                    let mut span_end = clause_start + p_lower.len();
                    let after = &trimmed_tail_lower[p_lower.len()..];
                    if after.starts_with(" project")
                        && is_word_boundary(
                            after.as_bytes(),
                            1,
                            " project".len(),
                        )
                    {
                        span_end += " project".len();
                    }
                    let range = pref_start..span_end;
                    if !blocked_ranges.iter().any(|r| ranges_overlap(r, &range)) {
                        candidate_project_phrase = Some((proj.name.clone(), range, false));
                        matched_known = true;
                        break;
                    }
                }
            }
            if matched_known {
                break;
            }

            // Otherwise look for explicit " project" suffix or placement clause
            let clause = trim_clause_tail(trimmed_tail);
            if clause.is_empty() {
                continue;
            }
            let clause_lower = clause.to_ascii_lowercase();

            if let Some(proj_kw_rel) = clause_lower.find(" project") {
                let proj_kw_end = proj_kw_rel + " project".len();
                if is_word_boundary(clause_lower.as_bytes(), proj_kw_rel + 1, proj_kw_end) {
                    let raw_name = clause[..proj_kw_rel].trim();
                    if !raw_name.is_empty() {
                        let span_end = clause_start + proj_kw_end;
                        let range = pref_start..span_end;
                        if !blocked_ranges.iter().any(|r| ranges_overlap(r, &range)) {
                            candidate_project_phrase = Some((raw_name.to_string(), range, true));
                            break;
                        }
                    }
                }
            } else if is_placement_prefix {
                let span_end = clause_start + clause.len();
                let range = pref_start..span_end;
                if !blocked_ranges.iter().any(|r| ranges_overlap(r, &range)) {
                    let matches = match_projects_by_phrase(clause, projects);
                    if !matches.is_empty() && (prefix.starts_with("add to") || prefix.starts_with("move")) {
                        candidate_project_phrase = Some((clause.to_string(), range, false));
                        break;
                    } else if explicit_section_phrase.is_none()
                        && (prefix.starts_with("add to") || prefix.starts_with("move"))
                    {
                        let sec_matches =
                            match_sections_by_phrase(clause, sections, default_project_id);
                        if !sec_matches.is_empty() {
                            explicit_section_phrase = Some((clause.to_string(), range));
                            break;
                        }
                    }

                    if !is_non_project_clause(clause)
                        && clause.split_whitespace().count() <= 4
                        && unknown_placement_fallback.is_none()
                    {
                        unknown_placement_fallback = Some(clause.to_string());
                    }
                }
            }
        }
        if candidate_project_phrase.is_some() {
            break;
        }
    }

    if let Some((phrase, range, explicit_kw)) = candidate_project_phrase {
        let matched = match_projects_by_phrase(&phrase, projects);
        if matched.len() == 1 {
            let proj = matched[0];
            let conf = if proj.name.eq_ignore_ascii_case(&phrase) {
                0.98
            } else {
                0.86
            };
            resolved_project_name = Some(proj.name.clone());
            consumed_ranges.push(range.clone());
            project_match = Some(SpanMatch {
                value: proj.id.clone(),
                range,
                confidence: conf,
            });
        } else if matched.len() > 1 {
            project_candidates = matched
                .iter()
                .map(|p| ProjectCandidate {
                    id: p.id.clone(),
                    name: p.name.clone(),
                    color: p.color.clone(),
                })
                .collect();
            warnings.push(format!(
                "Multiple projects matched '{phrase}'. Please choose a project."
            ));
            unresolved_expressions.push(phrase);
        } else if explicit_kw {
            warnings.push(format!(
                "No project named '{phrase}' was found. Task left unassigned (Inbox)."
            ));
            unresolved_expressions.push(format!("{phrase} project"));
        }
    } else if explicit_section_phrase.is_none() {
        if let Some(unknown_phrase) = unknown_placement_fallback {
            warnings.push(format!(
                "No project named '{unknown_phrase}' was found. Task left unassigned (Inbox)."
            ));
            unresolved_expressions.push(unknown_phrase);
        }
    }

    // Apply default project context if no explicit project was resolved and no candidates are pending
    let effective_project_id = project_match
        .as_ref()
        .map(|m| m.value.clone())
        .or_else(|| {
            if project_candidates.is_empty() {
                default_project_id.map(|s| s.to_string())
            } else {
                None
            }
        });

    if project_match.is_none() && project_candidates.is_empty() {
        if let Some(def_pid) = default_project_id {
            if let Some(proj) = projects.iter().find(|p| p.id == def_pid) {
                resolved_project_name = Some(proj.name.clone());
            }
        }
    }

    // 3. Resolve section phrase (explicit "... section" or contextual "add to Planning" / "put this in Testing")
    if let Some((sec_phrase, sec_range)) = explicit_section_phrase {
        let scoped_matches =
            match_sections_by_phrase(&sec_phrase, sections, effective_project_id.as_deref());

        if scoped_matches.len() == 1 {
            let sec = scoped_matches[0];
            if effective_project_id.is_none() {
                // Check if another project also has this section name across all projects
                let global_matches = match_sections_by_phrase(&sec_phrase, sections, None);
                if global_matches.len() > 1 {
                    section_candidates = global_matches
                        .iter()
                        .map(|s| SectionCandidate {
                            id: s.id.clone(),
                            project_id: s.project_id.clone(),
                            project_name: projects
                                .iter()
                                .find(|p| p.id == s.project_id)
                                .map(|p| p.name.clone())
                                .unwrap_or_else(|| "Project".to_string()),
                            name: s.name.clone(),
                        })
                        .collect();
                    warnings.push(format!(
                        "Section '{sec_phrase}' exists in multiple projects. Please choose one."
                    ));
                    unresolved_expressions.push(sec_phrase);
                } else {
                    // Unambiguously identifies both section and its owning project
                    if let Some(owner) = projects.iter().find(|p| p.id == sec.project_id) {
                        resolved_project_name = Some(owner.name.clone());
                        project_match = Some(SpanMatch {
                            value: owner.id.clone(),
                            range: sec_range.clone(),
                            confidence: 0.85,
                        });
                    }
                    resolved_section_name = Some(sec.name.clone());
                    consumed_ranges.push(sec_range.clone());
                    section_match = Some(SpanMatch {
                        value: sec.id.clone(),
                        range: sec_range,
                        confidence: 0.94,
                    });
                }
            } else {
                resolved_section_name = Some(sec.name.clone());
                consumed_ranges.push(sec_range.clone());
                section_match = Some(SpanMatch {
                    value: sec.id.clone(),
                    range: sec_range,
                    confidence: 0.96,
                });
            }
        } else if scoped_matches.len() > 1 {
            section_candidates = scoped_matches
                .iter()
                .map(|s| SectionCandidate {
                    id: s.id.clone(),
                    project_id: s.project_id.clone(),
                    project_name: projects
                        .iter()
                        .find(|p| p.id == s.project_id)
                        .map(|p| p.name.clone())
                        .unwrap_or_else(|| "Project".to_string()),
                    name: s.name.clone(),
                })
                .collect();
            warnings.push(format!(
                "Multiple sections matched '{sec_phrase}'. Please select one."
            ));
            unresolved_expressions.push(sec_phrase);
        } else {
            warnings.push(format!(
                "Section '{sec_phrase}' was not found in the selected project."
            ));
            unresolved_expressions.push(sec_phrase);
        }
    } else if let (Some(eff_pid), Some(def_sid)) = (effective_project_id.as_deref(), default_section_id) {
        // Preserve default section context ONLY when project did not switch away from default project
        if default_project_id == Some(eff_pid) {
            if let Some(sec) = sections
                .iter()
                .find(|s| s.id == def_sid && s.project_id == eff_pid)
            {
                resolved_section_name = Some(sec.name.clone());
                section_match = Some(SpanMatch {
                    value: sec.id.clone(),
                    range: 0..0,
                    confidence: 1.0,
                });
            }
        }
    }

    ProjectSectionParseResult {
        project_id: project_match,
        resolved_project_name,
        project_candidates,
        section_id: section_match,
        resolved_section_name,
        section_candidates,
        warnings,
        unresolved_expressions,
        consumed_ranges,
    }
}
