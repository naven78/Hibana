using System;
using System.IO;
using System.Runtime.InteropServices;
class ScreenReader {
 [StructLayout(LayoutKind.Sequential)]
 struct Bitmap { public IntPtr Ref,Pixels,Stride,Space; public int Color,Alpha,Width,Height,Flags; }
 [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate uint Size(string path);
 [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate void Load(string path,uint n,IntPtr dest);
 const string Lib="chrome_screen_ai.dll";
 [DllImport(Lib)] static extern void SetFileContentFunctions(Size s, Load l);
 [DllImport(Lib)] [return:MarshalAs(UnmanagedType.I1)] static extern bool InitOCRUsingCallback();
 [DllImport(Lib)] static extern void SetOCRLightMode([MarshalAs(UnmanagedType.I1)]bool b);
 [DllImport(Lib)] static extern IntPtr PerformOCR(ref Bitmap b,out uint n);
 [DllImport(Lib)] static extern void FreeLibraryAllocatedCharArray(IntPtr p);
 [DllImport(Lib)] static extern uint GetMaxImageDimension();
 static string Root=AppDomain.CurrentDomain.BaseDirectory;
 static string Model(string p) {
    string path=Path.GetFullPath(Path.Combine(Root,p));
    if(!path.StartsWith(Root,StringComparison.OrdinalIgnoreCase)||!File.Exists(path))return null;
    return path;
 }
 static Size size=p=>{var path=Model(p);return path==null?0:(uint)new FileInfo(path).Length;};
 static Load load=(p,n,dest)=>{var path=Model(p);if(path!=null){var bytes=File.ReadAllBytes(path);if(n<=bytes.Length)Marshal.Copy(bytes,0,dest,(int)n);}};
 static byte[] Ocr(int w,int h,byte[] data){
   var pin=GCHandle.Alloc(data,GCHandleType.Pinned);
   IntPtr result=IntPtr.Zero;
   try{
     var b=new Bitmap{Pixels=pin.AddrOfPinnedObject(),Stride=new IntPtr(w*4),Color=4,Alpha=1,Width=w,Height=h};
     uint n;result=PerformOCR(ref b,out n);
     if(result==IntPtr.Zero||n>16000000)throw new IOException("OCR result");
     var bytes=new byte[n];Marshal.Copy(result,bytes,0,bytes.Length);return bytes;
   }finally{if(result!=IntPtr.Zero)FreeLibraryAllocatedCharArray(result);pin.Free();}
 }
 static int Main(string[] args){
  bool persistent=args.Length>0&&args[0]=="--persistent";
  try{
   using(var input=new BinaryReader(Console.OpenStandardInput()))
   using(var output=new BinaryWriter(Console.OpenStandardOutput())){
    SetFileContentFunctions(size,load);if(!InitOCRUsingCallback())return 4;
    SetOCRLightMode(false);
    Console.Error.WriteLine(GetMaxImageDimension());
    if(persistent){output.Write(0x524f4248);output.Flush();}
    do{
     int w,h;try{w=input.ReadInt32();h=input.ReadInt32();}catch(EndOfStreamException){return 0;}
     if(w<1||h<1||w>4096||h>4096)return 2;
     byte[] data=input.ReadBytes(w*h*4);if(data.Length!=w*h*4)return 3;
     byte[] result=Ocr(w,h,data);
     if(persistent)output.Write(result.Length);
     output.Write(result);output.Flush();
    }while(persistent);
    return 0;
   }
  }catch(Exception e){Console.Error.WriteLine(e.GetType().Name);return 5;}
 }
}
