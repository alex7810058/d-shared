using System;
using System.IO;
using System.Windows.Forms;
using DSP.Calculation;
using DSP.DataService;
using DSP.DataService.Profile;
using DSP.DspService.Dsp;
using DSP.SupportServices;
using Guardant;
using Unity;
using Unity.Injection;
using Unity.Lifetime;

namespace DSP.WinUI
{
  internal class Program : IDisposable
  {
    private const string SystemTitle = "Dies Signal Processing";

    /// <summary> The main entry point for the application. </summary>
    [STAThread]
   private static void Main(string[] args)
	  {
      var prg = new Program();
      try {
        prg.Run(args);
      }
      catch (Exception ex) {
        WriteError(ex.Message, SystemTitle);
      }
      finally {
        prg.Dispose();
      }
    }

   #region Operations
   public void Run(string[] args)
   {
#if !DEBUG
    using (var grd = new GrdData())
      {
        if (grd.Init() != GrdE.OK || !grd.CheckKey())
        {
          MessageBox.Show("Вставьте ключ для продолжения работы программы",
            "Система обработки сигналов", MessageBoxButtons.OK, MessageBoxIcon.Error);
          return;
        }
      }
#endif
     Application.EnableVisualStyles();
     Application.SetCompatibleTextRenderingDefault(false);
     Profile.BaseDirectory = PathHelper.AppFolder;
     var mainForm = new MainForm();
     var container = My.Container;
     ConfigureContainer(container, mainForm);
     Application.Run(mainForm);
   }

   #endregion

   private static void WriteError(string msg, string source)
   {
     var container = My.Container;
     if (container.IsRegistered<ILogger>()) {
       var logger = container.Resolve<ILogger>();
       logger.WriteError(msg, source);
     }
   }

    /// <summary> Конфигурирование контейнера Unity </summary>
    /// <param name="container">Контейнер Unity</param>
    /// <param name="form">Главная форма</param>
    private static void ConfigureContainer(IUnityContainer container, Form form)
    {
      var profile = Profile.Create();
      var iniStg = new IniFileStorage(){Path = PathHelper.DiesProfilePath};
      var connStr = iniStg.GetString("General", "ArchiveConn", "Provider=MSDASQL.1;Data Source=Sadko32");
      var ci = ConnectionInfo.Parse(connStr);
      var dataService = new DataServiceLinq2db(ci);
      ILogger logger = new MessageBoxLogger();
      container
        .RegisterInstance(container)
        .RegisterInstance(form)
        .RegisterInstance(logger)
        .RegisterInstance(profile, new ContainerControlledLifetimeManager())
        .RegisterInstance<IDataService>(dataService, new ContainerControlledLifetimeManager())
        .RegisterType<DspManager>(new ContainerControlledLifetimeManager())
        .RegisterType<DspConfigForm>(new ContainerControlledLifetimeManager(),
          Invoke.Ctor(
            Inject.Parameter<Form>(form),
            Inject.Parameter<ILogger>(logger),
            Resolve.Parameter<DspManager>())
          )
        .RegisterType<CalculationForm>(new ContainerControlledLifetimeManager(),
          Invoke.Ctor(
            Inject.Parameter(form),
            Resolve.Parameter<DspConfigForm>(),
            Resolve.Parameter<DspManager>(),
            Resolve.Parameter<IDataService>(),
            Resolve.Parameter<IUnityContainer>()
            )
          )
        .RegisterType<WorkConfig>(new ContainerControlledLifetimeManager(),
          new InjectionConstructor(form, dataService, logger));
    }

    #region IDisposable Members
    private bool _disposed;
    public void Dispose()
    {
      if (_disposed) return;
      My.Dispose();
      _disposed = true;
    }
    #endregion

  }
}
