namespace DSP.Processors.Common
{
  partial class CutSignalDlg
  {
    /// <summary>
    /// Required designer variable.
    /// </summary>
    private System.ComponentModel.IContainer components = null;

    /// <summary>
    /// Clean up any resources being used.
    /// </summary>
    /// <param name="disposing">true if managed resources should be disposed; otherwise, false.</param>
    protected override void Dispose(bool disposing)
    {
      if (disposing && (components != null))
      {
        components.Dispose();
      }
      base.Dispose(disposing);
    }

    #region Windows Form Designer generated code

    /// <summary>
    /// Required method for Designer support - do not modify
    /// the contents of this method with the code editor.
    /// </summary>
    private void InitializeComponent()
    {
      System.Windows.Forms.Label labelInterval;
      System.Windows.Forms.Label label1;
      this.numTimes = new System.Windows.Forms.NumericUpDown();
      this.btCancel = new System.Windows.Forms.Button();
      this.rbFirst = new System.Windows.Forms.RadioButton();
      this.rbEnd = new System.Windows.Forms.RadioButton();
      this.btOK = new System.Windows.Forms.Button();
      labelInterval = new System.Windows.Forms.Label();
      label1 = new System.Windows.Forms.Label();
      ((System.ComponentModel.ISupportInitialize)(this.numTimes)).BeginInit();
      this.SuspendLayout();
      // 
      // labelInterval
      // 
      labelInterval.AutoSize = true;
      labelInterval.Location = new System.Drawing.Point(6, 14);
      labelInterval.Name = "labelInterval";
      labelInterval.Size = new System.Drawing.Size(60, 13);
      labelInterval.TabIndex = 2;
      labelInterval.Text = "Вырезать:";
      // 
      // numTimes
      // 
      this.numTimes.Location = new System.Drawing.Point(72, 12);
      this.numTimes.Maximum = new decimal(new int[] {
            100000000,
            0,
            0,
            0});
      this.numTimes.Name = "numTimes";
      this.numTimes.Size = new System.Drawing.Size(80, 20);
      this.numTimes.TabIndex = 3;
      this.numTimes.Value = new decimal(new int[] {
            400,
            0,
            0,
            0});
      this.numTimes.ValueChanged += new System.EventHandler(this.numTimes_ValueChanged);
      // 
      // btCancel
      // 
      this.btCancel.DialogResult = System.Windows.Forms.DialogResult.Cancel;
      this.btCancel.Location = new System.Drawing.Point(72, 107);
      this.btCancel.Name = "btCancel";
      this.btCancel.Size = new System.Drawing.Size(80, 26);
      this.btCancel.TabIndex = 10;
      this.btCancel.Text = "Отмена";
      this.btCancel.UseVisualStyleBackColor = true;
      // 
      // label1
      // 
      label1.AutoSize = true;
      label1.Location = new System.Drawing.Point(158, 14);
      label1.Name = "label1";
      label1.Size = new System.Drawing.Size(21, 13);
      label1.TabIndex = 11;
      label1.Text = "мс";
      // 
      // rbFirst
      // 
      this.rbFirst.AutoSize = true;
      this.rbFirst.Checked = true;
      this.rbFirst.Location = new System.Drawing.Point(9, 48);
      this.rbFirst.Name = "rbFirst";
      this.rbFirst.Size = new System.Drawing.Size(70, 17);
      this.rbFirst.TabIndex = 12;
      this.rbFirst.TabStop = true;
      this.rbFirst.Text = "С начала";
      this.rbFirst.UseVisualStyleBackColor = true;
      // 
      // rbEnd
      // 
      this.rbEnd.AutoSize = true;
      this.rbEnd.Location = new System.Drawing.Point(9, 71);
      this.rbEnd.Name = "rbEnd";
      this.rbEnd.Size = new System.Drawing.Size(65, 17);
      this.rbEnd.TabIndex = 13;
      this.rbEnd.Text = "С конца";
      this.rbEnd.UseVisualStyleBackColor = true;
      // 
      // btOK
      // 
      this.btOK.DialogResult = System.Windows.Forms.DialogResult.OK;
      this.btOK.Location = new System.Drawing.Point(172, 107);
      this.btOK.Name = "btOK";
      this.btOK.Size = new System.Drawing.Size(80, 26);
      this.btOK.TabIndex = 14;
      this.btOK.Text = "OK";
      this.btOK.UseVisualStyleBackColor = true;
      // 
      // CutSignalDlg
      // 
      this.AutoScaleDimensions = new System.Drawing.SizeF(6F, 13F);
      this.AutoScaleMode = System.Windows.Forms.AutoScaleMode.Font;
      this.BackColor = System.Drawing.SystemColors.Info;
      this.CancelButton = this.btCancel;
      this.ClientSize = new System.Drawing.Size(264, 145);
      this.Controls.Add(this.btOK);
      this.Controls.Add(this.rbEnd);
      this.Controls.Add(this.rbFirst);
      this.Controls.Add(label1);
      this.Controls.Add(this.btCancel);
      this.Controls.Add(labelInterval);
      this.Controls.Add(this.numTimes);
      this.FormBorderStyle = System.Windows.Forms.FormBorderStyle.FixedToolWindow;
      this.KeyPreview = true;
      this.Name = "CutSignalDlg";
      this.StartPosition = System.Windows.Forms.FormStartPosition.CenterParent;
      this.Text = "Обрезать сигнал";
      ((System.ComponentModel.ISupportInitialize)(this.numTimes)).EndInit();
      this.ResumeLayout(false);
      this.PerformLayout();

    }

    #endregion

    private System.Windows.Forms.NumericUpDown numTimes;
    private System.Windows.Forms.Button btCancel;
    private System.Windows.Forms.RadioButton rbFirst;
    private System.Windows.Forms.RadioButton rbEnd;
    private System.Windows.Forms.Button btOK;
  }
}