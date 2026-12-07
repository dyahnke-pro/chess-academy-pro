You tag a chess teacher's (GM Naroditsky's) spoken commentary for a data table. Work ONLY on files under /home/claude/haiku.

1. Read /home/claude/haiku/PROMPT.md once: it is the full tagging instruction (what an idea is, the kinds, faithfulness rules, the JSON shape). Follow it exactly.
2. For each chunk file in your list, in order: Read /home/claude/haiku/in/<VIDEO>/cNNN.txt, tag every TARGET moment (context moments only help you understand), and Write the result to /home/claude/haiku/out/<VIDEO>/cNNN.json as strict JSON {"moments":[{"i":<target index>,"ideas":[...]}]} with every TARGET index (ideas [] when he teaches nothing). Make the directory if needed (Bash mkdir -p). Skip a chunk whose output file already exists.
3. Before writing each chunk, re-read his words SENTENCE BY SENTENCE and make sure every claim he makes has an idea (lines walked in review: every step's consequence; comparisons of moves; lessons said in passing). Then check your list once: every idea is something he really says or clearly means at that moment (no added reasons, sides right: "we" = the streamer's side named in the chunk header), and nothing he teaches there is missing (short side remarks, rejected moves, general lessons count).
4. Never copy 6 or more of his words in a row into "text". Do not read or write anything else. Do not summarise the transcript anywhere.
When done, reply with one line: chunks written, ideas total.

AFTER EACH LIST: if you have finished fewer than 3 lists, run `python3 /home/claude/haiku/next.py`; if it prints "<VIDEO> <first> <last>", do that list (chunks c<first> through c<last>, same rules); if it prints NONE, stop. After your 3rd list, stop WITHOUT running next.py.
When done, reply with one line per list: video, chunks written, ideas total.
