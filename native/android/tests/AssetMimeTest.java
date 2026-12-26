package com.kanadojo.weboffline;
public final class AssetMimeTest {
    static void eq(Object actual,Object expected) {
        if(!java.util.Objects.equals(actual,expected))throw new AssertionError("Expected "+expected+", received "+actual);
    }
    public static void main(String[] args){
        eq(AssetMime.forPath("/overlay.html"),"text/html");
        eq(AssetMime.forPath("/overlay.js"),"application/javascript");
        eq(AssetMime.forPath("/overlay.css"),"text/css");
        eq(AssetMime.forPath("/ocr/scan.mjs"),"application/javascript");
        eq(AssetMime.forPath("/ocr/model.wasm"),"application/wasm");
        eq(AssetMime.forPath("/ocr/model.onnx"),"application/octet-stream");
        eq(AssetMime.encoding("text/html"),"UTF-8");
        eq(AssetMime.encoding("application/wasm"),null);
        eq(AssetMime.encoding("application/octet-stream"),null);
        System.out.println("PASS: OCR HTML, JavaScript/module, CSS, WASM, ONNX MIME and encoding");
    }
}