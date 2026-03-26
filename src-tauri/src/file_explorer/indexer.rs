use super::{FileEntry, SearchQuery, SearchResult, get_data_dir};
use tantivy::collector::TopDocs;
use tantivy::query::QueryParser;
use tantivy::schema::*;
use tantivy::{doc, Index, IndexWriter};

pub struct Indexer {
    index: Index,
    schema: Schema,
}

impl Indexer {
    pub fn new() -> Result<Self, Box<dyn std::error::Error>> {
        let index_path = get_data_dir().join("tantivy_index");
        std::fs::create_dir_all(&index_path)?;

        // Define schema
        let mut schema_builder = Schema::builder();
        schema_builder.add_i64_field("id", STORED | INDEXED);
        schema_builder.add_text_field("path", TEXT | STORED);
        schema_builder.add_text_field("name", TEXT | STORED);
        schema_builder.add_text_field("content", TEXT);
        schema_builder.add_text_field("extension", STRING | STORED);
        schema_builder.add_i64_field("size", INDEXED | STORED);
        schema_builder.add_i64_field("modified", INDEXED | STORED);
        let schema = schema_builder.build();

        // Create or open index
        let index = Index::open_or_create(
            tantivy::directory::MmapDirectory::open(&index_path)?,
            schema.clone(),
        )?;

        Ok(Self { index, schema })
    }

    pub fn get_writer(&self) -> Result<IndexWriter, Box<dyn std::error::Error>> {
        let writer = self.index.writer(50_000_000)?; // 50MB buffer
        Ok(writer)
    }

    pub fn index_file(
        &self,
        writer: &mut IndexWriter,
        file: &FileEntry,
        content: Option<&str>,
    ) -> Result<(), Box<dyn std::error::Error>> {
        let id = self.schema.get_field("id").unwrap();
        let path = self.schema.get_field("path").unwrap();
        let name = self.schema.get_field("name").unwrap();
        let content_field = self.schema.get_field("content").unwrap();
        let extension = self.schema.get_field("extension").unwrap();
        let size = self.schema.get_field("size").unwrap();
        let modified = self.schema.get_field("modified").unwrap();

        let mut doc = doc!(
            id => file.id,
            path => file.path.clone(),
            name => file.name.clone(),
            extension => file.extension.clone(),
            size => file.size as i64,
            modified => file.modified,
        );

        if let Some(text) = content {
            doc.add_text(content_field, text);
        }

        writer.add_document(doc)?;
        Ok(())
    }

    pub fn search(
        &self,
        query: &SearchQuery,
    ) -> Result<Vec<SearchResult>, Box<dyn std::error::Error>> {
        let reader = self.index.reader()?;

        let searcher = reader.searcher();

        // Build query
        let name_field = self.schema.get_field("name").unwrap();
        let content_field = self.schema.get_field("content").unwrap();
        let path_field = self.schema.get_field("path").unwrap();

        let query_parser = QueryParser::for_index(
            &self.index,
            vec![name_field, content_field, path_field],
        );

        let tantivy_query = query_parser.parse_query(&query.query)?;

        // Search
        let limit = query.limit.unwrap_or(100);
        let top_docs = searcher.search(&tantivy_query, &TopDocs::with_limit(limit))?;

        let mut results = Vec::new();
        let id_field = self.schema.get_field("id").unwrap();
        let path_field = self.schema.get_field("path").unwrap();
        let name_field = self.schema.get_field("name").unwrap();
        let extension_field = self.schema.get_field("extension").unwrap();
        let size_field = self.schema.get_field("size").unwrap();
        let modified_field = self.schema.get_field("modified").unwrap();

        for (score, doc_address) in top_docs {
            let retrieved_doc: tantivy::TantivyDocument = searcher.doc(doc_address)?;

            let id = retrieved_doc
                .get_first(id_field)
                .and_then(|v: &tantivy::schema::OwnedValue| v.as_i64())
                .unwrap_or(0);

            let path = retrieved_doc
                .get_first(path_field)
                .and_then(|v: &tantivy::schema::OwnedValue| v.as_str())
                .unwrap_or("")
                .to_string();

            let name = retrieved_doc
                .get_first(name_field)
                .and_then(|v: &tantivy::schema::OwnedValue| v.as_str())
                .unwrap_or("")
                .to_string();

            let extension = retrieved_doc
                .get_first(extension_field)
                .and_then(|v: &tantivy::schema::OwnedValue| v.as_str())
                .unwrap_or("")
                .to_string();

            let size = retrieved_doc
                .get_first(size_field)
                .and_then(|v: &tantivy::schema::OwnedValue| v.as_i64())
                .unwrap_or(0) as u64;

            let modified = retrieved_doc
                .get_first(modified_field)
                .and_then(|v: &tantivy::schema::OwnedValue| v.as_i64())
                .unwrap_or(0);

            results.push(SearchResult {
                file: FileEntry {
                    id,
                    path: path.clone(),
                    name,
                    extension: extension.clone(),
                    size,
                    modified,
                    created: 0,
                    file_type: super::FileType::from_extension(&extension),
                    mime_type: mime_guess::from_path(&path)
                        .first_or_octet_stream()
                        .to_string(),
                    content_indexed: true,
                    thumbnail_path: None,
                },
                score,
                highlights: vec![],
            });
        }

        Ok(results)
    }

    pub fn commit_writer(&self, writer: &mut IndexWriter) -> Result<(), Box<dyn std::error::Error>> {
        writer.commit()?;
        Ok(())
    }
}
