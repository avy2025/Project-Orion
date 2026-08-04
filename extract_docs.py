import docx
import sys

def extract_docx(filepath, outpath):
    doc = docx.Document(filepath)
    with open(outpath, 'w', encoding='utf-8') as f:
        for para in doc.paragraphs:
            f.write(para.text + '\n')

extract_docx(r'g:\PROJECT ORION\Documentation\Project_Orion_PRD.docx', 'prd_text.txt')
extract_docx(r'g:\PROJECT ORION\Documentation\Project_Orion_SRS_v1_1.docx', 'srs_text.txt')
print("Done extracting documents")
