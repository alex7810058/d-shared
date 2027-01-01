using System;
using System.Diagnostics;
using System.IO;
using System.Threading;
using System.Xml.Serialization;
using DSP.SupportServices;

namespace DSP.DataService.Profile
{
  /// <summary> Конфигурация (профиль) </summary>
  public sealed class Profile : IDisposable
  {
    #region Consts
    private const string ProfileFileName = "config_skvm.xml";
    #endregion

    #region Fields
    // ReSharper disable InconsistentNaming
    private static Profile _instance;
    private static readonly object _locker = new object();
    private FileSystemWatcher _profileWatcher;  // Отслеживаем изменения файла конфигураций
    public static string BaseDirectory = "";
    // ReSharper restore InconsistentNaming
    #endregion

    #region Constructors
    /// <summary> Создание экземпляра профиля при необходимости </summary>
    /// <returns>Экземпляр профиля</returns>
    public static Profile Create()
    {
      lock (_locker)
      {
        if (null != _instance) return _instance;
        Profile instance;
        try
        {
          instance = Load();
          instance.CreateProfileWatcher();
        }
        catch
        {
          instance = new Profile();
        }
        return (_instance = instance);
      }
    }

    /// <summary> Повторная загрузка настроек профиля </summary>
    /// <returns>Экземпляр профиля (новый)</returns>
    public static Profile Reload()
    {
      var newInstance = Load();
      Interlocked.Exchange(ref _instance, newInstance);
      return _instance;
    }
    #endregion

    #region Events
    public static event EventHandler OnProfileChange;
    #endregion

    #region Properties
    /// <summary> Путь к каталогу с профилем </summary>
    [XmlIgnore]
    public static string FolderName { get { return AppDomain.CurrentDomain.BaseDirectory; } }

    #endregion

    #region Operations
    /// <summary> Сохранение настроек в файл </summary>
    public void Save()
    {
      using (var writer = new StreamWriter(ProfileFilePath))
      {
        var serializer = new XmlSerializer(typeof(Profile));
        serializer.Serialize(writer, this);
      }
    }

    /// <summary> Загрузка настроек из файла </summary>
    private static Profile Load()
    {
      Profile result;
      using (var reader = new StreamReader(ProfileFilePath))
      {
        var deserializer = new XmlSerializer(typeof(Profile));
        result = (Profile)deserializer.Deserialize(reader);
      }
      return result;
    }
    #endregion

    #region Implementation
    private static string ProfileFilePath { get { return Path.Combine(FolderName, ProfileFileName); } }

    #endregion

    #region OnProfileChanged
    /// <summary> Создаем наблюдатель за файлом настроек </summary>
    private void CreateProfileWatcher()
    {
      _profileWatcher = new FileSystemWatcher(FolderName, "*.xml")
      {
        // Определяем события, которые будем отслеживать
        NotifyFilter = NotifyFilters.LastAccess
      };

      //привязываем обработчики событий
      _profileWatcher.Changed += OnProfileChanged;
      // Включаем наблюдение
      _profileWatcher.EnableRaisingEvents = true;
    }

    /// <summary> обработчик события изменения файла настроек </summary>
    private static void OnProfileChanged(object source, FileSystemEventArgs e)
    {
      // Немного ждем так как некоторое время доступ к файлу запрещен другой программой
      Thread.Sleep(500);
      // перечитать файл
      try
      {
        Reload();
        OnProfileChange?.Invoke(_instance, new EventArgs());
      }
      catch (Exception ex)
      {
        new MessageBoxLogger().WriteMessage(ex.Message, EventLogEntryType.Error);
      }
    }
    #endregion

    #region IDisposable Members
    private bool _disposed;

    public void Dispose()
    {
      if (_disposed) return;
      if (null != _profileWatcher)
      {
        _profileWatcher.Changed -= OnProfileChanged;
        _profileWatcher.Dispose();
      }
      _disposed = true;
    }
    #endregion
  }
}
