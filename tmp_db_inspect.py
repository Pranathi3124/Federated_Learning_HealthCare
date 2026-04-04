import sqlite3

dbs = ['hospital.db', 'hospital_fl.db']
output = []

for db in dbs:
    output.append("")
    output.append("=" * 60)
    output.append("DATABASE: " + db)
    output.append("=" * 60)
    try:
        conn = sqlite3.connect(db)
        cur = conn.cursor()
        cur.execute("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")
        tables = [row[0] for row in cur.fetchall()]
        output.append("Tables found: " + str(tables))

        for tbl in tables:
            output.append("")
            output.append("  TABLE: " + tbl)
            cur.execute("PRAGMA table_info(" + tbl + ")")
            cols = cur.fetchall()
            for col in cols:
                pk_flag = " [PK]" if col[5] else ""
                nn_flag = " NOT NULL" if col[3] else ""
                df_flag = (" DEFAULT " + str(col[4])) if col[4] is not None else ""
                output.append("    col: " + col[1] + " | type: " + col[2] + pk_flag + nn_flag + df_flag)

            cur.execute("SELECT COUNT(*) FROM " + tbl)
            count = cur.fetchone()[0]
            output.append("  Total rows: " + str(count))

            if count > 0:
                cur.execute("SELECT * FROM " + tbl + " LIMIT 3")
                rows = cur.fetchall()
                col_names = [desc[0] for desc in cur.description]
                output.append("  Column names: " + str(col_names))
                for r in rows:
                    safe_row = []
                    for val in r:
                        s = str(val)
                        if len(s) > 50:
                            s = s[:50] + "..."
                        safe_row.append(s)
                    output.append("  Row: " + str(safe_row))

        conn.close()
    except Exception as ex:
        output.append("Error: " + str(ex))

with open("tmp_db_output.txt", "w") as f:
    f.write("\n".join(output))

print("Done. Output written to tmp_db_output.txt")
