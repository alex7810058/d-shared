using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Xml;
using System.Xml.Schema;
using System.Xml.Serialization;

namespace DSP.DspService
{
  /// <summary> Формат словаря свойств </summary>
  [XmlRoot("Dictionary")]
  public class DataDictionary : Dictionary<string, object>, IXmlSerializable
  {
    public DataDictionary() { }

    public DataDictionary(string xml)
    {
      var xmlDict = FromXml(xml);
      foreach (var key in xmlDict.Keys)
        this[key] = xmlDict[key];
    }

    public XmlSchema GetSchema()
    {
      return null;
    }

    public void WriteXml(XmlWriter writer)
    {
      if (writer == null)
        throw new ArgumentNullException("writer", "Null XML writer for dictionary");

      foreach (var kv in this)
      {
        writer.WriteStartElement("Parameter");
        writer.WriteAttributeString("name", kv.Key);

        var valType = kv.Value.GetType();
        writer.WriteStartElement("Value");
        if (!XmlHelper.IsSimple(valType))
          writer.WriteAttributeString("type", valType.AssemblyQualifiedName);
        var valSerializer = new XmlSerializer(valType);
        valSerializer.Serialize(writer, kv.Value);

        writer.WriteEndElement(/*Value*/);
        writer.WriteEndElement(/*Parameter*/);
      }
    }

    public void ReadXml(XmlReader reader)
    {
      if (reader == null)
        throw new ArgumentNullException("reader", "Null XML reader for dictionary");

      var wasEmpty = reader.IsEmptyElement;
      reader.Read(/*Parameters*/);
      if (wasEmpty)
        return;

      while (reader.IsStartElement("Parameter"))
      {
        var key = reader.GetAttribute("name");
        reader.ReadStartElement("Parameter");
        Type valType = null;
        if (reader.HasAttributes)
        {
          var typeName = reader.GetAttribute("type");
          if (null != typeName)
            valType = Type.GetType(typeName);
        }
        reader.ReadStartElement("Value");
        if (null == valType)
        {
          valType = XmlHelper.ConvertSimpleType(reader, typeof(object));
        }
        var valSerializer = new XmlSerializer(valType);
        var value = valSerializer.Deserialize(reader);
        reader.ReadEndElement(/*Value*/);
        if (null != key)
          Add(key, value);
        reader.ReadEndElement(/*Parameter*/);
      }
      reader.ReadEndElement(/*Parameters*/);
    }

    public string ToXml()
    {
      string result;
      using (var sw = new StringWriter())
      {
        var xs = new XmlSerializer(GetType());
        xs.Serialize(sw, this);
        sw.Close();
        result = sw.ToString();
      }
      return result;
    }

    public DataDictionary Copy()
    {
      var copy = new DataDictionary();
      foreach (var record in this)
        copy.Add(record.Key, XmlHelper.Deserialize(XmlHelper.Serialize(record.Value)));
      return copy;
    }

    static public DataDictionary FromXml(string xml)
    {
      if (xml == null)
        throw new ArgumentNullException("xml", "Null XML string for dictionary reading");
      if (xml == string.Empty)
        return new DataDictionary();
      var reader = new StringReader(xml);
      var sr = new XmlSerializer(typeof(DataDictionary));
      return (DataDictionary)sr.Deserialize(reader);
    }
  }

  /// <summary> Вспомогательный класс </summary>
  public static class XmlHelper
  {
    public static string ArrayToString(Array array)
    {
      return string.Join(", ", array.Cast<object>().Select(o => o.ToString()).ToArray());
    }

    public static int[] ToIntArray(string str)
    {
      var delimiters = new[] { ',' };
      var strArray = str.Split(delimiters, StringSplitOptions.RemoveEmptyEntries);
      var array = new int[strArray.Length];
      for (var i = 0; i < strArray.Length; i++)
        array[i] = Convert.ToInt32(strArray[i]);
      return array;
    }

    public static double[] ToDoubleArray(string str)
    {
      var delimiters = new[] { ',' };
      var strArray = str.Split(delimiters, StringSplitOptions.RemoveEmptyEntries);
      var array = new double[strArray.Length];
      for (var i = 0; i < strArray.Length; i++)
        array[i] = Convert.ToDouble(strArray[i]);
      return array;
    }

    public static string Serialize(object obj)
    {
      var valType = obj.GetType();
      var strWriter = new StringWriter();
      var writer = XmlWriter.Create(strWriter, new XmlWriterSettings
      {
        Indent = true,
        OmitXmlDeclaration = true,
        NewLineHandling = NewLineHandling.Entitize,
        NewLineChars = "\r\n"
      });
      writer.WriteStartDocument();
      writer.WriteStartElement("Value");
      if (!IsSimple(valType))
        writer.WriteAttributeString("type", valType.AssemblyQualifiedName);
      var valSerializer = new XmlSerializer(valType);
      valSerializer.Serialize(writer, obj);
      writer.WriteEndElement(/*Value*/);
      writer.WriteEndDocument();
      writer.Close();
      return strWriter.GetStringBuilder().ToString();
    }

    public static object Deserialize(string xml)
    {
      var strReader = new StringReader(xml);
      var reader = XmlReader.Create(strReader);
      Type valType = null;
      var wasEmpty = reader.IsEmptyElement;
      reader.Read(/*<?xml>*/);
      if (wasEmpty)
        return null;

      if (reader.HasAttributes)
      {
        var typeName = reader.GetAttribute("type");
        if (null != typeName)
          valType = Type.GetType(typeName);
      }
      reader.ReadStartElement("Value");
      reader.Read();
      if (null == valType)
      {
        valType = ConvertSimpleType(reader, typeof(object));
      }
      var valSerializer = new XmlSerializer(valType);
      var value = valSerializer.Deserialize(reader);
      reader.ReadEndElement(/*Value*/);
      reader.Close();
      return value;
    }

    public static bool IsSimple(Type type)
    {
      return type.IsPrimitive
        || typeof(string) == type
        || typeof(DateTime) == type
        //|| typeof (TimeSpan) == type
        ;
    }

    public static Type ConvertSimpleType(XmlReader reader, Type defaultType)
    {
      var typeName = reader.Name;
      var type = defaultType;
      switch (typeName)
      {
        case "string": type = typeof(string); break;
        case "char": type = typeof(char); break;
        case "boolean": type = typeof(bool); break;
        case "int": type = typeof(int); break;
        case "byte": type = typeof(sbyte); break;
        case "unsignedByte": type = typeof(byte); break;
        case "long": type = typeof(long); break;
        case "unsignedLong": type = typeof(ulong); break;
        case "short": type = typeof(short); break;
        case "unsignedShort": type = typeof(ushort); break;
        case "float": type = typeof(float); break;
        case "double": type = typeof(double); break;
        case "decimal": type = typeof(decimal); break;
        case "time":
        case "date":
        case "dateTime": type = typeof(DateTime); break;
        default: System.Diagnostics.Debug.Assert(false); break;
      }
      return type;
    }
  }
}

